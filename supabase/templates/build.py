#!/usr/bin/env python3
"""Builds the Supabase Auth e-mails (confirmation.html, recovery.html).

Edit the texts or the layout here, then run:  python3 supabase/templates/build.py
Never edit the generated .html files by hand.

Language: the page language sent as redirectTo wins, then the language stored
at sign-up (user metadata `lang`), then German. See src/server/auth/mailLanguage.ts.
"""
from pathlib import Path

HERE = Path(__file__).parent
LANGS = ["de", "en", "ru", "uk"]  # "de" is the fallback
FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif"

SHARED = {
    "de": dict(
        tagline="Online-Terminbuchung",
        help="Brauchen Sie Hilfe?", write="Schreiben Sie uns:",
        regards="Mit freundlichen Grüßen", team="Ihr LiveTermin-Team",
        by='entwickelt von <a href="https://www.labrity.com" style="color:#3a66e0;text-decoration:underline">Labrity</a>', owner="Inhaber", country="Deutschland",
        privacy="Datenschutz", security="Sicherheit.",
        auto="Dies ist eine automatische E-Mail. Sie wurde versendet, weil Ihre Adresse bei LiveTermin angegeben wurde.",
    ),
    "en": dict(
        tagline="Online appointment booking",
        help="Need help?", write="Write to us:",
        regards="Kind regards", team="The LiveTermin team",
        by='developed by <a href="https://www.labrity.com" style="color:#3a66e0;text-decoration:underline">Labrity</a>', owner="Owner", country="Germany",
        privacy="Privacy policy", security="Security.",
        auto="This is an automated email. It was sent because your address was entered on LiveTermin.",
    ),
    "ru": dict(
        tagline="Онлайн-запись",
        help="Нужна помощь?", write="Напишите нам:",
        regards="С уважением", team="команда LiveTermin",
        by='разработка <a href="https://www.labrity.com" style="color:#3a66e0;text-decoration:underline">Labrity</a>', owner="Владелец", country="Германия",
        privacy="Конфиденциальность", security="Безопасность.",
        auto="Это автоматическое письмо: оно отправлено, потому что ваш адрес указали в LiveTermin.",
    ),
    "uk": dict(
        tagline="Онлайн-запис",
        help="Потрібна допомога?", write="Напишіть нам:",
        regards="З повагою", team="команда LiveTermin",
        by='розробка <a href="https://www.labrity.com" style="color:#3a66e0;text-decoration:underline">Labrity</a>', owner="Власник", country="Німеччина",
        privacy="Конфіденційність", security="Безпека.",
        auto="Це автоматичний лист: його надіслано, тому що вашу адресу вказали в LiveTermin.",
    ),
}

MAILS = {
    "recovery": {
        "de": dict(
            subject="Ihr Code für ein neues Passwort – LiveTermin",
            preview="Ihr Code ist 1 Stunde gültig.",
            title="Passwort zurücksetzen",
            text="Guten Tag! Für Ihr Konto wurde ein neues Passwort angefordert. Hier ist Ihr Code:",
            valid="Der Code ist 1 Stunde gültig",
            stepsTitle="SO GEHT ES WEITER",
            steps=[("Zurück zur Seite", "Die Seite zum Zurücksetzen ist noch in Ihrem Browser geöffnet."),
                   ("Code eingeben", "Alle Ziffern aus dem Feld oben."),
                   ("Neues Passwort festlegen", "Danach melden Sie sich damit an.")],
            safe="Geben Sie diesen Code an niemanden weiter. Wenn Sie kein neues Passwort angefordert haben, müssen Sie nichts tun: Ihr bisheriges Passwort bleibt gültig.",
        ),
        "en": dict(
            subject="Your code for a new password – LiveTermin",
            preview="Your code is valid for 1 hour.",
            title="Reset your password",
            text="Hello! A new password was requested for your account. Here is your code:",
            valid="The code is valid for 1 hour",
            stepsTitle="WHAT TO DO NEXT",
            steps=[("Go back to the page", "The password reset page is still open in your browser."),
                   ("Enter the code", "All the digits from the box above."),
                   ("Set a new password", "Then sign in with it.")],
            safe="Do not share this code with anyone. If you did not ask for a new password, you do not need to do anything: your old password still works.",
        ),
        "ru": dict(
            subject="Код для нового пароля — LiveTermin",
            preview="Ваш код действует 1 час.",
            title="Восстановление пароля",
            text="Здравствуйте! Для вашего аккаунта запрошен новый пароль. Вот ваш код:",
            valid="Код действует 1 час",
            stepsTitle="ЧТО ДЕЛАТЬ ДАЛЬШЕ",
            steps=[("Вернитесь на страницу", "Страница восстановления пароля осталась открытой в браузере."),
                   ("Введите код", "Все цифры из рамки выше."),
                   ("Задайте новый пароль", "После этого войдите с ним.")],
            safe="Никому не сообщайте этот код. Если вы не просили новый пароль, ничего не делайте: старый продолжит работать.",
        ),
        "uk": dict(
            subject="Код для нового пароля — LiveTermin",
            preview="Ваш код діє 1 годину.",
            title="Відновлення пароля",
            text="Вітаємо! Для вашого акаунта запитано новий пароль. Ось ваш код:",
            valid="Код діє 1 годину",
            stepsTitle="ЩО РОБИТИ ДАЛІ",
            steps=[("Поверніться на сторінку", "Сторінка відновлення пароля залишилася відкритою в браузері."),
                   ("Введіть код", "Усі цифри з рамки вище."),
                   ("Задайте новий пароль", "Після цього увійдіть із ним.")],
            safe="Нікому не повідомляйте цей код. Якщо ви не просили новий пароль, нічого не робіть: старий і далі працюватиме.",
        ),
    },
    # Sent to business owners AND clients, so the wording fits both.
    "confirmation": {
        "de": dict(
            subject="Bitte bestätigen Sie Ihre E-Mail-Adresse – LiveTermin",
            preview="Nur noch ein Schritt bis zum Abschluss der Registrierung.",
            title="Willkommen bei LiveTermin",
            text="Guten Tag! Vielen Dank für Ihre Registrierung. Bitte bestätigen Sie jetzt Ihre E-Mail-Adresse.",
            button="E-Mail bestätigen",
            fallback="Funktioniert die Schaltfläche nicht? Kopieren Sie diesen Link in Ihren Browser:",
            stepsTitle="DAS ERWARTET SIE",
            steps=[("Online buchen", "Termine jederzeit, ganz ohne Telefonanruf."),
                   ("Alles an einem Ort", "Ihre Termine immer im Blick.")],
            safe="Wenn Sie sich nicht registriert haben, müssen Sie nichts tun. Klicken Sie bitte nicht auf die Schaltfläche.",
        ),
        "en": dict(
            subject="Please confirm your email address – LiveTermin",
            preview="Just one step left to finish signing up.",
            title="Welcome to LiveTermin",
            text="Hello! Thank you for signing up. Please confirm your email address now.",
            button="Confirm email",
            fallback="Button not working? Copy this link into your browser:",
            stepsTitle="WHAT TO EXPECT",
            steps=[("Online booking", "Appointments at any time, no phone call needed."),
                   ("Everything in one place", "Your appointments always at a glance.")],
            safe="If you did not sign up, you do not need to do anything. Please do not click the button.",
        ),
        "ru": dict(
            subject="Подтвердите ваш email — LiveTermin",
            preview="Остался один шаг до завершения регистрации.",
            title="Добро пожаловать в LiveTermin",
            text="Здравствуйте! Спасибо за регистрацию. Теперь подтвердите ваш адрес электронной почты.",
            button="Подтвердить email",
            fallback="Кнопка не работает? Скопируйте ссылку в браузер:",
            stepsTitle="ЧТО ВАС ЖДЁТ",
            steps=[("Онлайн-запись", "В любое время, без телефонных звонков."),
                   ("Всё в одном месте", "Ваши записи всегда перед глазами.")],
            safe="Если вы не регистрировались, ничего не делайте и не нажимайте на кнопку.",
        ),
        "uk": dict(
            subject="Підтвердьте ваш email — LiveTermin",
            preview="Залишився один крок до завершення реєстрації.",
            title="Ласкаво просимо до LiveTermin",
            text="Вітаємо! Дякуємо за реєстрацію. Тепер підтвердьте вашу адресу електронної пошти.",
            button="Підтвердити email",
            fallback="Кнопка не працює? Скопіюйте посилання в браузер:",
            stepsTitle="ЩО НА ВАС ЧЕКАЄ",
            steps=[("Онлайн-запис", "У будь-який час, без телефонних дзвінків."),
                   ("Усе в одному місці", "Ваші записи завжди перед очима.")],
            safe="Якщо ви не реєструвалися, нічого не робіть і не натискайте на кнопку.",
        ),
    },
}


def language_prelude() -> str:
    """Go template: sets $lang."""
    out = '{{- $lang := "de" -}}{{- if .Data.lang }}{{ $lang = .Data.lang }}{{ end -}}'
    for lang in LANGS:
        out += f'{{{{- if eq .RedirectTo (printf "%s/?mail_lang={lang}" .SiteURL) }}}}{{{{ $lang = "{lang}" }}}}{{{{ end -}}}}'
    return out


def switch(variants: dict) -> str:
    out = ""
    for i, lang in enumerate(l for l in LANGS if l != "de"):
        out += f'{{{{ {"if" if i == 0 else "else if"} eq $lang "{lang}" }}}}{variants[lang]}'
    return out + "{{ else }}" + variants["de"] + "{{ end }}"


def steps_html(steps) -> str:
    rows = "".join(
        f'<tr><td valign="top" style="width:40px;padding:0 0 16px"><div style="width:28px;height:28px;line-height:28px;border-radius:8px;background:#eaf1ff;color:#3a66e0;text-align:center;font-size:13px;font-weight:700">{n}</div></td>'
        f'<td style="padding:2px 0 16px;font-size:15px;line-height:1.5;color:#3d3d3d"><b style="color:#111111">{title}</b><br>{text}</td></tr>'
        for n, (title, text) in enumerate(steps, 1)
    )
    return f'<table role="presentation" cellpadding="0" cellspacing="0">{rows}</table>'


def action_html(kind: str, m: dict) -> str:
    if kind == "recovery":
        return (
            '<div style="background:#f6f5f2;border-radius:12px;padding:22px;text-align:center">'
            '<div style="font-size:36px;font-weight:700;letter-spacing:8px;color:#111111">{{ .Token }}</div>'
            f'<div style="margin-top:6px;font-size:13px;color:#6e6e6e">{m["valid"]}</div></div>'
        )
    return (
        f'<a href="{{{{ .ConfirmationURL }}}}" style="display:inline-block;background:#111111;color:#f6f5f2;text-decoration:none;padding:16px 34px;border-radius:10px;font-size:16px;font-weight:600">{m["button"]}</a>'
        f'<p style="margin:16px 0 0;font-size:13px;line-height:1.6;color:#6e6e6e;word-break:break-all">{m["fallback"]}<br>'
        '<a href="{{ .ConfirmationURL }}" style="color:#3a66e0">{{ .ConfirmationURL }}</a></p>'
    )


def body(kind: str, lang: str) -> str:
    s, m = SHARED[lang], MAILS[kind][lang]
    return f'''<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>{m["title"]}</title>
<style>@media(max-width:480px){{.pad{{padding-left:20px!important;padding-right:20px!important}}h1{{font-size:23px!important}}}}</style>
</head>
<body style="margin:0;padding:24px 12px;background:#f6f5f2;font-family:{FONT}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">{m["preview"]}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e4e2de;border-radius:16px;overflow:hidden">
<tr><td class="pad" style="padding:30px 32px;border-bottom:1px solid #e4e2de">
<div style="font-size:22px;font-weight:600;color:#111111">LiveTermin</div>
<div style="margin-top:4px;font-size:13px;color:#6e6e6e">{s["tagline"]}</div></td></tr>
<tr><td class="pad" style="padding:36px 32px 4px">
<h1 style="margin:0 0 14px;font-size:27px;line-height:1.25;color:#111111">{m["title"]}</h1>
<p style="margin:0 0 26px;font-size:16px;line-height:1.6;color:#3d3d3d">{m["text"]}</p>
{action_html(kind, m)}</td></tr>
<tr><td class="pad" style="padding:30px 32px 4px">
<div style="margin-bottom:14px;font-size:13px;font-weight:700;color:#6e6e6e">{m["stepsTitle"]}</div>
{steps_html(m["steps"])}</td></tr>
<tr><td class="pad" style="padding:6px 32px 30px">
<div style="background:#f6f5f2;border-radius:12px;padding:18px 20px;font-size:14px;line-height:1.6;color:#3d3d3d"><b style="color:#111111">{s["security"]}</b> {m["safe"]}</div>
<p style="margin:22px 0 0;font-size:15px;line-height:1.6;color:#3d3d3d"><b style="color:#111111">{s["help"]}</b><br>{s["write"]} <a href="mailto:labrity@web.de" style="color:#3a66e0">labrity@web.de</a></p>
<p style="margin:22px 0 0;font-size:15px;line-height:1.6;color:#3d3d3d">{s["regards"]},<br><b style="color:#111111">{s["team"]}</b></p></td></tr>
<tr><td class="pad" style="padding:26px 32px 30px;background:#f6f5f2;border-top:1px solid #e4e2de;font-size:13px;line-height:1.8;color:#6e6e6e">
<b style="color:#111111">LiveTermin</b> — {s["by"]}<br>
<a href="https://www.labrity.com" style="color:#111111">Labrity</a> · {s["owner"]}: Andreas Tonn<br>
Sessendrupweg 54 · 48161 Münster · {s["country"]}<br>
labrity@web.de<br>
<a href="{{{{ .SiteURL }}}}/impressum" style="color:#111111">Impressum</a> · <a href="{{{{ .SiteURL }}}}/datenschutz" style="color:#111111">{s["privacy"]}</a><br>
<span style="display:inline-block;margin-top:10px">{s["auto"]}</span>
</td></tr>
</table>
</body>
</html>
'''


def subject(kind: str) -> str:
    return language_prelude() + switch({l: MAILS[kind][l]["subject"] for l in LANGS})


def main() -> None:
    for kind in MAILS:
        html = language_prelude() + "\n" + switch({l: body(kind, l) for l in LANGS})
        (HERE / f"{kind}.html").write_text(html, encoding="utf-8")
        (HERE / f"{kind}.subject.txt").write_text(subject(kind) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
