// Times in a video's description ("0:00 Intro", "12:34 - Topic", "End 1:02:03"): the watch page's Description panel
// makes a line that has one a choice that plays from there (watch-page.ts timedLines).

/** A time as m:ss, mm:ss or h:mm:ss, minutes and seconds below 60 (so no 16:9), nothing of a longer number or word
 * after it */
var TIME = '(?:(\\d{1,2}):)?([0-5]?\\d):([0-5]\\d)(?!\\w|[:.,/]\\d)';
/** A time of day by what follows it: AM, PM (not "Am", a German word), Uhr, a time zone */
var NO_CLOCK = '(?!\\s*(?:[ap]m\\b|[AP]M\\b|[aApP]\\.\\s?[mM]\\b|[Uu]hr\\b|UTC|GMT|CES?T\\b|[ECMP][SD]?T\\b|IST\\b|JST\\b|BST\\b|MSK\\b))';
/** At the line's start, after bullets, brackets and signs (emoji too) and a number of the list ("1. 0:00") */
var AT_START = new RegExp('^[\\s*#>|~=+_"\'(\\[{.\\-\\u00a0-\\u00bf\\u2000-\\u2bff\\u3000-\\u303f\\ufe0f\\ud83c-\\ud83e\\udc00-\\udfff]*' +
    '(?:\\d{1,3}\\s?[.)\\-]\\s+)?[(\\[]?' + TIME + NO_CLOCK);
/** At its end, alone or as a span ("Intro 0:00 - 1:30": its first), not on from a number, a word or an address */
var AT_END = new RegExp('(^|[^\\w:.,/@%=?&#+$])' + TIME + '(?:\\s*[-\\u2013\\u2014]\\s*[\\d:]+)?[\\s)\\]}.,;!]*$');
/** Before a time at the end that is none of the video's: "at 18:00" in a few languages, a ratio, a date, an address */
var NOT_BEFORE = /(?:^|\s)(?:at|um|ab|à|às|las|alle|в|о|ratio)\s*$|\d[.\/\-]\d{1,2}(?:[.\/\-]\d{0,4})?,?\s*$|:\/\/\S*$/i;

/** The time (s) a line of a description starts or ends with (-1: none). A time in the middle of a sentence is left as
 * text */
export function timestampIn(line: string): number {
    var m = AT_START.exec(line);
    var at = 1;
    if (!m) {
        m = AT_END.exec(line);
        at = 2;
        if (!m || NOT_BEFORE.test(line.substr(0, m.index + m[1].length))) {
            return -1;
        }
    }
    return Number(m[at] || 0) * 3600 + Number(m[at + 1]) * 60 + Number(m[at + 2]);
}
