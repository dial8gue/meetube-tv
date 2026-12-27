// The viewer's Yandex account, for Yandex's lively voices (Voice): its OAuth token, asked as the voice-over-translation
// browser extension asks it (its app's id, PKCE, no secret), without a browser on the TV: the page shows the address of
// Yandex's sign-in page as a code to scan (link), the viewer signs in on the phone, and Yandex shows a 7-digit code
// there, which the viewer types on the TV (code). The token is kept in the app's own preferences, never handed to the
// page: the page learns only the account's login.
package io.yash.meetube.tv;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.util.Base64;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.UUID;

import okhttp3.FormBody;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;

final class YandexAccount {
    /** The voice-over-translation extension's app at Yandex's (github.com/ilyhalight/voice-over-translation) */
    private static final String CLIENT = BuildConfig.YANDEX_CLIENT_ID;
    private static final String OAUTH = "https://oauth.yandex.ru";
    private static final String REDIRECT = OAUTH + "/verification_code";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final SharedPreferences kept;
    private final OkHttpClient client = Net.client();
    /** The sign-in the page's code asks for (link): its verifier (PKCE) */
    private String verifier;

    YandexAccount(Context c) {
        kept = c.getSharedPreferences("yandex", Context.MODE_PRIVATE);
    }

    /** The token (null: not signed in, or it ran out) */
    synchronized String token() {
        String token = kept.getString("token", null);
        return token != null && kept.getLong("ends", 0) > System.currentTimeMillis() ? token : null;
    }

    /** The account as the page takes it: {login} ({}: not signed in) */
    synchronized String about() {
        JSONObject o = new JSONObject();
        try {
            if (token() != null) {
                o.put("login", kept.getString("login", ""));
            }
        } catch (JSONException e) {
            // (nothing to tell)
        }
        return o.toString();
    }

    /** The address of Yandex's sign-in page for a new sign-in (its code to scan) */
    synchronized String link() {
        byte[] random = new byte[32];
        RANDOM.nextBytes(random);
        verifier = base64(random);
        String challenge;
        try {
            challenge = base64(MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
        return Uri.parse(OAUTH + "/authorize").buildUpon()
                .appendQueryParameter("response_type", "code")
                .appendQueryParameter("client_id", CLIENT)
                .appendQueryParameter("redirect_uri", REDIRECT)
                .appendQueryParameter("force_confirm", "1")
                .appendQueryParameter("state", UUID.randomUUID().toString())
                .appendQueryParameter("code_challenge", challenge)
                .appendQueryParameter("code_challenge_method", "S256")
                .build().toString();
    }

    /** The code Yandex showed the viewer, for the token (on the caller's thread: a network request): the account's
     * login, or the failure as the page tells it ('code' a wrong or old code, 'network', 'refused') */
    JSONObject code(String code) {
        JSONObject result = new JSONObject();
        try {
            String v;
            synchronized (this) {
                v = verifier;
            }
            if (v == null || code == null || !code.trim().matches("[0-9]{4,12}")) {
                return result.put("error", "code");
            }
            FormBody form = new FormBody.Builder()
                    .add("grant_type", "authorization_code")
                    .add("code", code.trim())
                    .add("client_id", CLIENT)
                    .add("redirect_uri", REDIRECT)
                    .add("code_verifier", v)
                    .build();
            JSONObject got;
            try (Response r = client.newCall(new Request.Builder().url(OAUTH + "/token").post(form).build()).execute()) {
                got = new JSONObject(r.body().string());
            }
            String token = got.optString("access_token", "");
            if (token.isEmpty()) {
                String error = got.optString("error", "");
                return result.put("error", error.equals("invalid_grant") || error.equals("bad_verification_code") ? "code" : "refused");
            }
            long ends = System.currentTimeMillis() + got.optLong("expires_in", 365L * 24 * 3600) * 1000;
            String login = "";
            try (Response r = client.newCall(new Request.Builder().url("https://login.yandex.ru/info?format=json")
                    .header("Authorization", "OAuth " + token).build()).execute()) {
                if (r.code() == 200) {
                    login = new JSONObject(r.body().string()).optString("login", "");
                }
            } catch (IOException | JSONException e) {
                // (signed in all the same: the login is a name to show)
            }
            synchronized (this) {
                verifier = null;
                kept.edit().putString("token", token).putLong("ends", ends).putString("login", login).apply();
            }
            return result.put("login", login);
        } catch (IOException e) {
            return put(result, "network");
        } catch (JSONException e) {
            return put(result, "refused");
        }
    }

    /** Signed out: the token forgotten */
    synchronized void signOut() {
        verifier = null;
        kept.edit().clear().apply();
    }

    private static JSONObject put(JSONObject o, String error) {
        try {
            return o.put("error", error);
        } catch (JSONException e) {
            return o;
        }
    }

    private static String base64(byte[] b) {
        return Base64.encodeToString(b, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
    }
}
