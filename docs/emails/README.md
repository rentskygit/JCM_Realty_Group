# Plantillas de correo (Supabase Auth)

Supabase → **Authentication → Emails → Templates**. En cada plantilla pega el **asunto** y el
HTML completo del archivo (ábrelo con un editor de texto, selecciona todo y copia). Guarda.

| Plantilla en Supabase | Asunto (Subject) | Archivo |
|---|---|---|
| Confirm signup | Confirm your email — JCM Realty Group | 1-confirm-signup.html |
| Invite user | You've been invited to JCM Realty Group | 2-invite-user.html |
| Magic link | Your sign-in link — JCM Realty Group | 3-magic-link.html |
| Change email address | Confirm your new email — JCM Realty Group | 4-change-email.html |
| Reset password | Reset your password — JCM Realty Group | 5-reset-password.html |
| Reauthentication | Your verification code — JCM Realty Group | 6-reauthentication.html |

No cambies lo que está entre llaves (`{{ .ConfirmationURL }}`, `{{ .Token }}`, `{{ .Email }}`,
`{{ .NewEmail }}`): Supabase los reemplaza por el enlace, el código o el correo de cada persona.

El correo del código de activación (cuentas creadas desde Airtable) lo envía la web con el
mismo diseño (`src/lib/email-template.ts`); no hay que configurarlo aquí.
