// Settings › Add-ons › Yandex voice-over › Yandex account: the sign-in for Yandex's lively voices, without a browser on
// the TV. A code to scan opens Yandex's sign-in page on the phone (api/voice.ts yandexLink: a new sign-in each time the
// page opens); once signed in there, Yandex shows a 7-digit code, typed here with the keys or the remote's numbers and
// handed to the shell, which asks Yandex for the token and keeps it (YandexAccount.java). Signed in, the page says as
// whom, and OK signs out. Back closes it. Its look: the text page's (by-langs), the code to scan on white beside it.
import { h, setShown, setText } from '../core/dom.js';
import { tr } from '../core/i18n.js';
import { digit, KEY } from '../core/keys.js';
import { quiet } from '../core/problems.js';
import { yandexCode, yandexLink, yandexLogin, yandexSignOut } from '../api/voice.js';
import { Keyboard, KeyboardLabels } from '../ui/keyboard.js';
import { drawQr } from '../ui/qr.js';
import { toast } from '../ui/toast.js';
import { sideKey } from '../ui/youtube-keyboard.js';

var DELETE = 'Delete';
var DONE = 'Done';
/** The code Yandex shows has this many digits */
var DIGITS = 7;
var QR_SIZE = 300;

export class YandexPage {
    el: HTMLElement;
    shown = false;
    private title: HTMLElement;
    private steps: HTMLElement;
    private qr: HTMLCanvasElement;
    private field: HTMLElement;
    private said: HTMLElement;
    private keyboard: Keyboard;
    private labels: KeyboardLabels;
    /** A code is with Yandex: keys wait for its answer */
    private checking = false;
    /** The key that signs out, named in the app's language */
    private out = tr('Sign out');
    /** Told when the account changed (signed in or out) */
    changed: () => void = function () { return undefined; };

    constructor(parent: HTMLElement) {
        var self = this;
        this.el = h('div', 'by-langs by-yandex');
        this.title = this.el.appendChild(h('div', 'by-langs-title')) as HTMLElement;
        this.qr = this.el.appendChild(h('canvas', 'by-yandex-qr')) as HTMLCanvasElement;
        this.steps = this.el.appendChild(h('div', 'by-yandex-steps')) as HTMLElement;
        this.field = this.el.appendChild(h('div', 'by-langs-field by-yandex-field')) as HTMLElement;
        this.said = this.el.appendChild(h('div', 'by-yandex-said')) as HTMLElement;
        this.labels = { space: ' ', del: DELETE, clear: tr('Clear'), enter: DONE };
        this.keyboard = new Keyboard(this.labels, function () { self.draw(); }, this.digitLines());
        this.keyboard.typer = function (text, key) { return /^[0-9]$/.test(key) && text.length < DIGITS ? text + key : text; };
        this.keyboard.actions[DONE] = function () { self.send(); };
        this.keyboard.actions[this.out] = function () { self.signOut(); };
        this.dress();
        var keys = this.el.appendChild(h('div', 'by-langs-keys by-yandex-keys')) as HTMLElement;
        keys.appendChild(this.keyboard.el);
        setShown(this.el, false);
        parent.appendChild(this.el);
    }

    open(): void {
        this.shown = true;
        this.checking = false;
        this.show();
        setShown(this.el, true);
        this.keyboard.setFocused(true);
    }

    close(): void {
        if (this.shown) {
            this.shown = false;
            setShown(this.el, false);
        }
    }

    layer(): HTMLElement | null {
        return this.shown ? this.el : null;
    }

    onKey(code: number): boolean {
        if (code === KEY.BACK) {
            this.close();
            return true;
        }
        if (this.checking) {
            return true;
        }
        if (!this.keyboard.onKey(code)) {
            this.keyboard.typeKey(code);
        }
        this.draw();
        // (the last digit typed with the remote's numbers: no need to go to the tick)
        if (this.keyboard.text.length === DIGITS && digit(code) >= 0) {
            this.send();
        }
        return true;
    }

    /** As the account is now: signed in (who, and OK signs out), or a new sign-in's code to scan and the digits */
    private show(): void {
        var login = yandexLogin();
        var signedIn = login !== null;
        setShown(this.qr, !signedIn);
        setShown(this.field, !signedIn);
        if (signedIn) {
            setText(this.title, tr('Yandex account'));
            setText(this.steps, login ? tr('Signed in to Yandex as {1}. Lively voices are used where Yandex has them for the video\'s language.', login)
                : tr('Signed in to Yandex. Lively voices are used where Yandex has them for the video\'s language.'));
            setText(this.said, '');
            this.keyboard.setLayout(this.labels, [[this.out]], this.out);
            this.dress();
            return;
        }
        setText(this.title, tr('Sign in to Yandex'));
        var steps = this.steps;
        steps.innerHTML = '';
        [tr('1. Scan the code with your phone\'s camera.'), tr('2. Sign in to Yandex there and allow access.'),
            tr('3. Type here the 7-digit code Yandex shows you.')].forEach(function (line, i) {
            steps.appendChild(h('div', i ? 'by-yandex-step' : 'by-yandex-step by-yandex-step--first', line));
        });
        setText(this.said, tr('Lively voices need a Yandex account; the standard voice works without one.'));
        this.keyboard.setLayout(this.labels, this.digitLines(), '1');
        this.dress();
        this.keyboard.setValue('');
        this.draw();
        var link = yandexLink();
        if (link) {
            drawQr(this.qr, link, QR_SIZE).then(null, quiet('yandex', 'The code to scan was not drawn', 'warn'));
        }
    }

    private digitLines(): string[][] {
        return [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], [DELETE, '0', DONE]];
    }

    private dress(): void {
        sideKey(this.keyboard, DELETE, 'backspace');
        sideKey(this.keyboard, DONE, 'check');
        sideKey(this.keyboard, this.out);
    }

    private draw(): void {
        var text = this.keyboard.text;
        var shown = '';
        for (var i = 0; i < DIGITS; i++) {
            shown += (i ? ' ' : '') + (i < text.length ? text.charAt(i) : '_');
        }
        setText(this.field, shown);
    }

    /** The digits typed, to Yandex by the shell */
    private send(): void {
        var self = this;
        var code = this.keyboard.text;
        if (code.length !== DIGITS) {
            setText(this.said, tr('Type all 7 digits of the code Yandex shows.'));
            return;
        }
        this.checking = true;
        setText(this.said, tr('Checking the code with Yandex…'));
        yandexCode(code, function (login, error) {
            self.checking = false;
            if (!self.shown) {
                return;
            }
            if (login !== null) {
                toast(login ? tr('Signed in to Yandex as {1}', login) : tr('Signed in to Yandex'), 'check');
                self.changed();
                self.close();
                return;
            }
            if (error === 'code') {
                // (a code is good once and for a while: a new sign-in to scan)
                self.show();
                setText(self.said, tr('That code did not work. Scan the new code and try again.'));
                return;
            }
            self.keyboard.setValue('');
            self.draw();
            setText(self.said, error === 'network' ? tr('Yandex could not be reached. Try again.') : tr('Yandex refused the sign-in. Try again.'));
        });
    }

    private signOut(): void {
        yandexSignOut();
        toast(tr('Signed out of Yandex'), 'check');
        this.changed();
        this.show();
    }
}
