# Chetqn Auth ko samjho aur chalao

Maan lo tumne Google se sign in kiya. Dashboard khula aur MySQL mein tumhara account ban gaya. Ab **Security** se GitHub link karte ho. Agli baar Google ya GitHub se aao, tumhari profile, Account ID aur role wahi rahenge.

Kal tum apni Blog website banaoge to usse **Admin panel → Applications** se register karoge. Phir Blog par aane wale log bhi Chetqn Auth se sign in kar sakenge.

| Mujhe kya karna hai? | Kahan dekhun? |
| --- | --- |
| Project chalana ya band karna hai | [IntelliJ se start](#intellij-se-khud-start-karna) |
| OTP dekhna hai ya Gmail se bhejna hai | [Email aur Mailpit](#email-aur-mailpit) |
| Docker mein data kahan hai? | [Docker aur MySQL](#docker-aur-mysql) |
| Users ya tables dekhni hain | [Database dekho](#database-dekho) · [Connection error](#test-connection-fail-ho-to) · [17 tables](#mysql-ki-17-tables) |
| Dashboard aur admin panel samajhna hai | [Apna account](#apna-dashboard) · [Admin banana](#admin-kaise-bante-hain) · [Admin panel](#admin-panel) |
| Apni website jodni hai | [Application registration](#apni-website-jodo) |
| Files aur commands samajhni hain | [Folders](#project-ke-folders) · [Private files](#private-local-folder) · [Scripts](#scripts-ka-kaam) |
| GitHub ya live server par jaana hai | [GitHub aur privacy](#github-aur-privacy) · [Deployment](#deployment-ke-baad-admin-access) |

## Roz ka kaam

### IntelliJ se khud start karna

Pehli baar setup kar rahe ho to [required software](LOCAL.md#start-and-stop) check kar lo. Mac par daily start ke liye ye steps hain.

1. **Docker Desktop** kholo. Engine running hone do.
2. IntelliJ mein **File → Open** se poora project folder kholo. **View → Tool Windows → Terminal** par jao.
3. Terminal mein `ls` chalao. Jis folder mein `frontend`, `server` aur `scripts` ek saath dikhen, use project root bolte hain. Isi folder se command chalao.

   ```sh
   ./scripts/dev.sh
   ```

4. Pehli baar packages download honge aur Java code build hoga. Jab `Sign in at http://localhost:5173` aaye, [Sign in](http://localhost:5173/sign-in) kholo. Terminal chalta rehne do.
5. Kaam ho jaaye to usi terminal mein **Ctrl+C** dabao. Doosre terminal se band karna ho to `./scripts/dev.sh --stop` chalao.

Launcher Java aur React ko band karta hai. Jo Docker containers chal rahe hain, woh chalte rehte hain. Unhe bhi rokna ho to project root mein ye command chalao. Database ka volume bacha rahega.

```sh
docker compose --env-file .local/dev.env -f compose.local.yaml stop
```

Agli baar Docker Desktop kholkar phir `./scripts/dev.sh` chalao. Agar database aur keys wahi hain to account aur admin access pehle ki tarah kaam karenge.

**IntelliJ ka Run button use karna ho** to **Run → Edit Configurations → + → Shell Script** mein `scripts/dev.sh` select karo. Working directory mein project root aur interpreter mein `/bin/bash` rakho. Agar Shell Script option na mile to Terminal use karo. Sirf Java class ka Run button dabane se React aur Docker services khud start nahi hoti hain.

## Email aur Mailpit

**Mailpit tumhare computer par ek test inbox hai.** Maan lo tumne `alex@example.com` se account banaya. Default local setup mein server email Mailpit ko deta hai. Us address par asli email nahi jaati. Tum apne browser mein message dekh sakte ho.

1. [Create an account](http://localhost:5173/sign-up) kholo. Naam, test email aur 12–128 characters ka test password do.
2. [Mailpit](http://127.0.0.1:8025) mein sabse nayi email kholo. Uska 6-digit code wapas verification page par daalo.
3. Code sahi hai to `users` table mein account banega aur dashboard khulega.

Code 10 minute tak chalta hai. 30 second ke baad naya code mangwa sakte ho. Resend ke baad sabse naya code use karo. **Forgot password?** ki email mein link hota hai jo 15 minute ke andar ek baar use kar sakte ho.

### Asli email bhejni ho

Google Account mein **2-Step Verification** on karo. Agar option available hai to [App Password](https://myaccount.google.com/apppasswords) banao. Launcher band karke `.local/mail.env` private editor mein kholo.

| Setting | Kya bharna hai |
| --- | --- |
| `GMAIL_ADDRESS` | Jis Gmail se email bhejni hai |
| `GMAIL_APP_PASSWORD` | Google ka 16-character App Password. Apna normal Gmail password kabhi mat daalna. |

Values quotes ke andar bharo aur `./scripts/dev.sh` dobara chalao. Gmail set ho to launcher Mailpit download ya start nahi karega. Agar pehle se is project ka Mailpit chal raha hai to use rok dega. Ab recipient ka asli inbox check karo. Dono values blank karke restart karoge to Mailpit wapas chalega.

**Google se login** aur **Gmail se mail bhejna** alag settings hain. Google aur GitHub sign-in ki keys `.local/providers.env` mein jaati hain. [Provider setup](LOCAL.md#google-and-github) mein dono ke exact callback URL diye hain.

| Kaunsa code hai? | Kahan milega? | Kab lagta hai? |
| --- | --- | --- |
| Email OTP | Mailpit ya real inbox | Nayi email verify karne ke liye |
| Authenticator code | Phone ki authenticator app mein, har 30 second mein badalta hai | Two-step sign-in, admin unlock aur admin changes ke liye |
| Recovery code | Authenticator setup ya regeneration par mile 8 codes mein se ek | Phone na mile to account mein sign in karne ke liye. Admin unlock ke liye authenticator chahiye. |
| Admin setup key | Server par `admin.sh` chalane ke baad terminal mein | Sirf pehle admin ko activate karne ke liye |

Email ka design badalna ho to [layout](../server/src/main/resources/templates/layout.html), [verification email](../server/src/main/resources/templates/verify.html) aur [reset email](../server/src/main/resources/templates/reset.html) dekho. [EmailService](../server/src/main/java/me/chetqn/auth/service/EmailService.java) message, plain text aur logo ko jodkar mail bhejta hai.

## Docker aur MySQL

Docker Desktop mein MySQL chalta hai, isliye local database isi Mac par hai. Docker har project ke liye alag version, port aur storage rakhne deta hai. Is project ka MySQL `3307` se milta hai. Mac par pehle se install MySQL apne `3306` par chal sakta hai.

| Naam | Seedha matlab | Is project mein |
| --- | --- | --- |
| Image | Ready software ki copy | `mysql:9.7.0` |
| Container | Us image se chalta hua MySQL server | `chetqn-auth-local-mysql-1` |
| Volume | Jahan database ki files rehti hain | `chetqn-auth-local_dev-db`, container mein `/var/lib/mysql` |
| Database ya schema | Ek project ki tables ka group | `chetqn_auth` |
| Table | Ek tarah ke records ki list | `users` mein har account ki ek row |
| Port | Connection ka number | Mac se `3307`, container ke andar `3306` |

Mac par browser se login karoge to request ka raasta aisa hoga.

```text
Browser → React (5173) → Spring Boot (8080) → MySQL (3307 on Mac)
                                                   ↓
                                       chetqn_auth database
                                                   ↓
                                           Docker volume
```

IntelliJ aur Workbench seedha `127.0.0.1:3307` se connect hote hain. Docker us connection ko MySQL container ke `3306` par bhejta hai. Mailpit ka apna container hai. Uska `1025` port email lene ke liye aur `8025` inbox dekhne ke liye hai.

Pehle start par MySQL khali volume mein database banata hai. Phir **Flyway** numbered SQL files chala kar tables banata hai. Agli baar sirf naye database changes lagte hain. Mac par pehle se install MySQL use karna ho to [external database setup](LOCAL.md#optional-existing-mysql-instance) dekho. Sirf port badalne se accounts transfer nahi hote.

> Docker Desktop ke **Volumes** mein storage dikhti hai. Rows dekhne ke liye MySQL se connect karo. Volume delete karne, Docker reset karne ya `down -v` chalane se data ja sakta hai. Connection error ke liye ye steps mat use karna.

## Database dekho

### Sabse aasaan tareeka

Docker mein local MySQL running ho to project root se ye command chalao.

```sh
./scripts/view-local.sh
```

Report mein users, admins, linked providers, sessions, apps aur recent activity dikhegi. Ye command sirf data padhti hai. Naam aur email private rakho.

Agar pehle setup ho chuka hai aur abhi sirf MySQL start karna hai, ye chalao.

```sh
docker compose --env-file .local/dev.env -f compose.local.yaml up -d --wait mysql
```

### IntelliJ mein MySQL connect karo

**+** se IntelliJ mein existing database ka connection save hota hai. Isse naya database nahi banta.

1. **View → Tool Windows → Database** kholo. Option na dikhe to **Settings → Plugins** mein **Database Tools and SQL** check karo.
2. **+ → Data Source → MySQL** select karo. **General** tab mein ye details bharo.

| Field | Default local value |
| --- | --- |
| Name | `Chetqn Auth Local` |
| Host | `127.0.0.1` |
| Port | `3307`. Agar `DB_PORT` badla hai to uski value do. |
| Authentication | User & Password |
| User | `chetqn_user` |
| Password | `.local/dev.env` se sirf `DB_PASSWORD=` ke baad ki value |
| Database | `chetqn_auth` |
| URL | `jdbc:mysql://127.0.0.1:3307/chetqn_auth` |

Password field mein database user ka password do. Website ka password, root password aur Gmail App Password alag hain. URL mein password mat likho.

**Download missing driver files** dikhe to download hone do. Phir **Test Connection → Apply → OK** karo. Sirf dekhna hai to **Options → Read-only** bhi select kar lo. **Schemas** mein `chetqn_auth` select karo aur refresh karo. Ab **chetqn_auth → Tables → users** kholo.

MySQL Workbench mein bhi yahi details chalti hain. **MySQL Connections → + → Standard TCP/IP** se connection banao. Phir **Schemas → chetqn_auth → Tables** expand karo.

### Docker Desktop se tables dekho

**Containers → chetqn-auth-local → mysql → Exec** kholo. Container ka poora naam `chetqn-auth-local-mysql-1` ho sakta hai. Agar `mailpit` khola hai to wapas jaakar `mysql` kholo.

Shell mein ye command likho.

```sh
mysql -u chetqn_user -p chetqn_auth
```

`Enter password` par `.local/dev.env` se `DB_PASSWORD` ki value do. Type karte waqt kuch dikhai na dena normal hai. Jab `mysql>` dikhne lage tab SQL queries chalao. Kaam poora ho to `exit` likho.

### Pehli SQL queries

IntelliJ mein data source par right-click karke **New → Query Console** kholo. Ek query select karke Mac par **⌘ + Enter** dabao. Docker ke `mysql>` par bhi yahi queries chalti hain.

```sql
SELECT DATABASE(), VERSION(), @@port;
SHOW TABLES;

SELECT account_role, COUNT(*) AS accounts
FROM chetqn_auth.users
GROUP BY account_role;

SELECT full_name, email, account_role, enabled
FROM chetqn_auth.users
ORDER BY created_at DESC
LIMIT 10;
```

Pehli query mein `3306` aayega. Ye container ke andar ka port hai. Doosri saari tables dikhati hai. Teesri mein har role ke accounts ki ginti hai. Aakhri query mein sabse naye 10 accounts dikhte hain. Aur reports ke liye [view-local.sql](../scripts/view-local.sql) kholo.

### Test Connection fail ho to

Project root se pehle status check karo.

```sh
docker compose --env-file .local/dev.env -f compose.local.yaml ps
```

| Problem | Kya check karo |
| --- | --- |
| Connection refused ya timeout | Docker Desktop chalu hai aur MySQL `healthy` hai? Ports mein `127.0.0.1:3307->3306/tcp` dekho. |
| Access denied | Port aur username check karo. Saved password hata kar original `DB_PASSWORD` ki value do. File mein naya password likhne se existing MySQL user ka password nahi badlega. |
| Driver missing | **Download missing driver files** chalao. Driver IntelliJ ko MySQL se baat karne deta hai. |
| Public Key Retrieval is not allowed | MySQL driver update karo. TLS ke liye `jdbc:mysql://127.0.0.1:3307/chetqn_auth?sslMode=REQUIRED` try karo. |
| Unknown database ya khali list | Port, database ka naam aur **Schemas** check karo. Pehli baar Java server ko start hone do taaki Flyway tables bana sake. |
| `mysql: command not found` | Docker Desktop mein MySQL container ka **Exec** kholo. Mac ke terminal se report ke liye `./scripts/view-local.sh` chala sakte ho. |
| Report chal rahi hai lekin IntelliJ connect nahi ho raha | Report container ke andar chalti hai. IntelliJ Mac ka port, driver aur saved password use karta hai. In teenon ko check karo. |

Driver download fail ho aur Java build pehle chal chuka ho to **Data Sources and Drivers → Drivers → MySQL → Driver Files → + → Custom JARs** dekho. Mac file picker mein **⌘ + Shift + G** se `~/.m2/repository/com/mysql/mysql-connector-j/` kholo. Version folder mein `mysql-connector-j-<version>.jar` select karo. Driver class `com.mysql.cj.jdbc.Driver` hai.

## MySQL ki 17 tables

Default setup mein [V5 tak ki migrations](../server/src/main/resources/db/migration/) lagne ke baad ye 17 tables milti hain. Khali table bhi normal hai. Maan lo sabne email verify kar li, to pending registration ki list khali ho sakti hai.

### Account aur verification

| Table | Ismein kya hai? |
| --- | --- |
| `users` | Har verified account ki ek row. Naam, email, role, password ka hash aur account active hai ya blocked, yahan milta hai. |
| `social_accounts` | Google ya GitHub ki ID kis Chetqn account se judi hai. Dono linked hain to ek user ki do rows ho sakti hain. |
| `email_verifications` | Naye signup ki temporary details, OTP ka protected record, attempts aur expiry. Verify hone par account `users` mein banta hai. |
| `password_reset_tokens` | Har user ke latest reset link ka protected record aur expiry. |
| `two_factor_credentials` | Authenticator ki encrypted key aur aakhri accepted code ka time step. Isse wahi code dobara nahi chalta. |
| `recovery_codes` | Abhi tak use na hue recovery codes ke protected records. Ek code use karte hi uski row hat jaati hai. |
| `login_challenges` | Pehla sign-in step ho gaya lekin authenticator ya recovery code abhi baaki hai. |

### Browser aur admin

| Table | Ismein kya hai? |
| --- | --- |
| `SPRING_SESSION` | Browser sessions aur unki expiry. Guest ki session bhi ban sakti hai. Isliye rows ki ginti logged-in users se alag ho sakti hai. |
| `SPRING_SESSION_ATTRIBUTES` | Session ke andar ki private details, jaise sign-in status aur pending provider request. |
| `admin_setup` | Pehle admin ke liye temporary key ka hash, Account ID aur expiry. Permanent role `users.account_role` mein hai. |
| `activity_events` | Sign-in, security aur admin actions ka record. Aam taur par pichhle 90 din ki activity rehti hai. |

### Connected apps aur database updates

| Table | Ismein kya hai? |
| --- | --- |
| `managed_applications` | Admin panel mein register hui website ka address, logo, status aur kis admin ne add kiya. |
| `oauth2_registered_client` | Usi website ka client ID, secret ka hash, callback aur allowed scopes. |
| `authorization_requests` | Login poora hone tak website ki request. Isse server ko pata rehta hai ki user ko kahan wapas bhejna hai. |
| `oauth2_authorization` | App ko diye gaye code, tokens aur unki expiry. Ye data private rakho. |
| `oauth2_authorization_consent` | Spring ka consent record. Trusted apps ke liye alag consent screen nahi hai, isliye ye khali ho sakti hai. |
| `flyway_schema_history` | Database par kaunsi SQL migration kab chali aur successful hui ya nahi. |

**Hash** ek aisi value hai jisse server baad mein check kar sakta hai ki diya gaya password ya code sahi hai. Original password dekhne ke liye koi page nahi hai. Account ya app ka access badalna ho to admin panel use karo. Tables manually edit karne se login aur security checks par asar pad sakta hai.

## Apna dashboard

[Overview](http://localhost:5173/dashboard) aur [Security](http://localhost:5173/security) tumhare apne account ke liye hain.

| Option | Kya kar sakte ho? |
| --- | --- |
| **Edit profile** | Naam aur photo badlo. Email ke paas tick ka matlab address verify ho chuka hai. |
| **Last sign-in** | Is browser ka device aur login ka time dekho. **Manage sessions** se Security ka sessions section khulta hai. |
| **Set password / Change password** | Social login wale account par password set karo. Purana password badalne ke liye current password chahiye. |
| **Authenticator app** | Phone se two-step verification lagao. Regular user ke liye optional hai. Admin ko ye on rakhna hota hai. |
| **Recovery codes** | Bache hue codes ki ginti dekho. **Regenerate** se 8 naye codes milte hain aur purane band ho jaate hain. |
| **Connected accounts** | Isi account mein Google ya GitHub ka sign-in option jodo. |
| **Account ID** | Is account ki permanent ID copy karo. Pehla admin banate waqt ye kaam aati hai. |
| **Sign out** | Is browser ka Chetqn Auth session band karo. |
| **Sign out everywhere** | Apne saare Chetqn Auth sessions band karo. Doosri websites ka login unki apni settings ke hisaab se chalta hai. |

### Google aur GitHub par same email ho to

Agar pehle Google se login kiya tha aur GitHub se aate waqt **This email already has an account** aaye, to pehle Google se login karo. Phir **Security → Connected accounts → Link GitHub** chuno. GitHub par wahi verified primary email honi chahiye. Details dekhkar **Confirm link** karo.

Ab dono methods se wahi account khulega. Baaki Chetqn Auth sessions band ho jayenge. Ye step tabhi karo jab dono accounts tumhare hain. [Linking ke rules](ARCHITECTURE.md#link-a-sign-in-method) mein poora flow hai.

## Admin kaise bante hain

Sirf do roles hain. `USER` apna account sambhalta hai. `ADMIN` poore system ke users, apps aur sessions bhi manage karta hai. Role database mein save hota hai. Kisi ka email ya admin password code mein fix nahi hai.

### Pehla admin

Agar database mein pehle se admin hai to [doosra admin](#doosra-admin) wala tareeka use karo.

1. Normal account se login karo. **Security → Authenticator app → Set up** kholo. QR code scan karo aur phone ka code daalo. Saare 8 recovery codes private jagah save karo.
2. **Security** se **Account ID** copy karo. Doosre terminal mein project root se `./scripts/admin.sh` chalao.
3. Account ID do. Terminal mein ek private key milegi. Ye usi account ke liye 10 minute tak valid hai. Kisi ko share mat karo.
4. **Security** refresh karo. **Activate admin access** mein setup key aur phone ka naya code daalo. Agar login ko 15 minute se zyada ho gaye hain to dobara sign in karo.
5. Ab role `ADMIN` hai. **Admin panel** 15 minute ke liye khulta hai. **Lock** dabane se panel band hota hai. Role wahi rehta hai.

### Doosra admin

Maan lo tum apni team ke kisi member ko admin banana chahte ho. Pehle woh apne account par authenticator setup kare. Phir tum **Admin panel → Users** mein uska email search karo. Account kholkar **Manage access → Grant admin access** chuno. Zaroorat ho to **Check again** dabao.

Confirm karte waqt **apne phone** ka fresh code do. Doosre user ko dobara sign in karna hoga. Ab dono admins ke paas barabar permissions hain. Doosra admin tumhara admin access bhi hata sakta hai, isliye sirf trusted person ko ye role do.

Khud ko block ya demote nahi kar sakte. Doosre admin ko block karna ho to pehle **Remove admin access** karo. Isse account aur uske linked logins bache rehte hain.

## Admin panel

| Page | Kis kaam ka hai? |
| --- | --- |
| [Overview](http://localhost:5173/admin) | Total users, aaj ke signups, active sessions, apps, pichhle 14 din ka graph aur recent activity. Din UTC ke hisaab se badalta hai. |
| [Users](http://localhost:5173/admin/users) | Naam, email ya ID se account dhoondo. Role, login methods aur security dekho. Access do ya hatao, block, unblock ya sign out karo. Block karne par account rehta hai. |
| [Applications](http://localhost:5173/admin/applications) | Website register, edit, enable ya disable karo. Client secret badalne par website ke backend mein bhi naya secret lagao. |
| [Active sessions](http://localhost:5173/admin/sessions) | Signed-in devices aur last activity dekho. **Revoke** se kisi doosre browser ka session band kar sakte ho. |
| [Activity](http://localhost:5173/admin/activity) | Sign-in attempts, security aur admin changes ko event type se filter karo. |
| [Settings](http://localhost:5173/admin/settings) | Issuer, login endpoints, public signing keys aur Google, GitHub aur email ka status dekho. Private keys server par rehti hain. |

Har admin change ke liye naya authenticator code chahiye. Ek code abhi use kiya hai to agla aane do.

## Apni website jodo

Maan lo tumne Blog banaya hai. Blog par **Sign in with Chetqn** dene ke liye do jagah kaam hoga.

### Chetqn Auth mein

[Admin panel → Applications → Register application](http://localhost:5173/admin/applications/new) kholo. Apni website ke hisaab se details bharo.

| Field | Example |
| --- | --- |
| Application name | `My Blog` |
| Website URL | `https://blog.example.com` |
| Callback URL | `https://blog.example.com/auth/callback` |
| Logo | Website ka logo, agar dikhana hai |
| Scopes | `openid` zaroori hai. Naam chahiye to `profile` aur verified email chahiye to `email` bhi chuno. |

Callback woh backend route hai jahan login ka result aayega. Authenticator se confirm karo. **Client ID** aur ek baar dikhne wala **Client Secret** private jagah save karo.

### Blog ke backend mein

Blog ke backend par issuer, client ID, secret aur wahi callback set karo. [OpenID Connect guide](ARCHITECTURE.md#integrating-a-trusted-app) ke hisaab se sign-in button aur callback ka code jodo. Secret React ya browser mein mat rakho.

- **Reader Chetqn Auth mein pehle se signed in hai.** Blog usse Auth par bhejega. Session valid hai to Auth seedha Blog ko ek baar chalne wala code dega.
- **Reader signed in nahi hai.** Pehle sign-in page khulega. Verification poori hone ke baad Blog ko code milega.

Dono cases mein Blog ka backend code ke badle tokens leta hai, identity check karta hai aur Blog ka apna session banata hai. Blog mein kaun post likh sakta hai, ye Blog decide karega.

## Project ke folders

Ek sign-in ko follow karo. `frontend/` form dikhata hai. `server/` password aur permissions check karta hai. MySQL account aur session sambhalta hai. Java ka jawab aane par React agla page dikhata hai.

| File ya folder | Kyun hai? |
| --- | --- |
| [README.md](../README.md) | Project ka introduction aur sabse pehle chalne wali commands |
| [docs/](./) | [Local setup](LOCAL.md), [architecture](ARCHITECTURE.md), [deployment](DEPLOYMENT.md) aur ye guide |
| [frontend/](../frontend/) | Sign-in forms, dashboard aur admin panel |
| [server/](../server/) | Java backend, login rules, email aur database updates |
| [scripts/](../scripts/) | Setup, start, checks, reports aur backup ki commands |
| `.local/` | Is computer ki private settings aur kuch generated files |
| [compose.local.yaml](../compose.local.yaml) | Local Docker mein MySQL aur Mailpit ke ports aur storage |
| [compose.yaml](../compose.yaml) | Production mein MySQL, Spring Boot aur Caddy ke containers |
| [Caddyfile](../Caddyfile) | Live site par HTTPS aur routing. Page React se aata hai aur API request Java ko jaati hai. |
| [.env.example](../.env.example) | Production settings ka example. Asli values private files mein jaati hain. |
| [.gitignore](../.gitignore) | Git ko batata hai ki private aur generated files mein se kya skip karna hai. |
| [.gitattributes](../.gitattributes) | Alag operating systems par scripts ki line endings sahi rakhta hai. |
| `.git/` | Tumhare local commits, branches aur Git settings. Isse sambhal kar rakho. |

### Frontend aur server ke andar

| Kya dekhna hai? | Kahan milega? |
| --- | --- |
| URL, page aur browser tab ka title | [frontend/src/app.tsx](../frontend/src/app.tsx) |
| Sign-in, apna account aur admin pages | [auth](../frontend/src/auth/), [account](../frontend/src/account/) aur [admin](../frontend/src/admin/) |
| Buttons, input aur common design | [components](../frontend/src/components/) aur [index.css](../frontend/src/index.css) |
| API call aur form ke rules | [frontend/src/lib/](../frontend/src/lib/) aur [API guide](../frontend/API.md) |
| Sirf UI try karna | [frontend/demo/](../frontend/demo/) temporary data use karta hai. [Demo steps](../frontend/README.md#run-the-standalone-ui-demo) mein details hain. |
| Frontend packages aur commands | [package.json](../frontend/package.json) mein list hai. `package-lock.json` exact versions rakhta hai. |
| Java ki shuruaat | [AuthApplication.java](../server/src/main/java/me/chetqn/auth/AuthApplication.java) |
| Request aur response | [controller](../server/src/main/java/me/chetqn/auth/controller/) URL handle karta hai. [dto](../server/src/main/java/me/chetqn/auth/dto/) mein data ke fields hain. |
| Login, mail, account aur app registration ke rules | [service](../server/src/main/java/me/chetqn/auth/service/), [security](../server/src/main/java/me/chetqn/auth/security/) aur [config](../server/src/main/java/me/chetqn/auth/config/) |
| Java se MySQL mein account padhna ya save karna | [entity](../server/src/main/java/me/chetqn/auth/entity/) aur [repository](../server/src/main/java/me/chetqn/auth/repository/) |
| Email design, server settings aur SQL changes | [resources](../server/src/main/resources/), [templates](../server/src/main/resources/templates/) aur [migrations](../server/src/main/resources/db/migration/) |
| Backend packages aur build | [pom.xml](../server/pom.xml) aur [Maven wrapper](../server/mvnw) |
| Automated tests | [Frontend tests](../frontend/tests/) aur [Java tests](../server/src/test/) |
| Production images kaise banti hain | [Frontend Dockerfile](../frontend/Dockerfile) aur [Server Dockerfile](../server/Dockerfile) |

### Private .local folder

Mac Finder mein **⌘ + Shift + period** se hidden files dikh sakti hain. `.local/` ko Git, ZIP, screenshots aur chats se bahar rakho.

| Naam | Kya hai? |
| --- | --- |
| `dev.env` | MySQL password, port, database ka naam, master key, signing key ka path aur local issuer |
| `signing.pem` | Tokens sign karne ki private key. Doosri websites public key se signature check karti hain. |
| `providers.env` | Google aur GitHub ke private login credentials. Zaroorat par [khud banao](LOCAL.md#google-and-github). |
| `mail.env` | Gmail address aur App Password. Dono blank hon to Mailpit use hoga. |
| `dev-server.jar` | Java backend ki compiled copy. Launcher isse dobara bana leta hai. |
| `dev.pid` aur `dev.stop` | Launcher ko running process pehchanne aur band karne mein madad milti hai. |
| `backups/` | Backup script ki default output directory, agar script chalayi hai. |
| `production/` | Production setup ki alag private files, agar is machine par banayi hain. |

**Kya sambhal kar rakhna hai?** Users MySQL volume mein hain. Unke saath sahi master key, signing key aur private settings bhi chahiye. Inka encrypted backup rakho. Nayi keys banane se purane accounts ka authenticator recover nahi hota.

**Kya dobara ban sakta hai?** `frontend/node_modules/` mein installed packages, `frontend/dist/` mein browser build aur `server/target/` mein Java build hota hai. Agli install ya build par ye wapas aa sakte hain. Original code, lockfiles aur migrations Git mein rakho.

### IntelliJ ke sections

**External Libraries** mein Java aur Maven packages dikhte hain. **Scratches and Consoles** mein notes aur query consoles hote hain. Database Tools ke **data**, **schema** aur **schema.layouts** export aur formatting ke helpers hain. Real rows **Database → chetqn_auth → Tables** mein dikhti hain. Connected SQL console ki query asli database par chalti hai.

## Scripts ka kaam

Ye commands project root se chalti hain. Daily start ke liye pehli command kaafi hai.

| Local script | Kab chalaoge? |
| --- | --- |
| [dev.sh](../scripts/dev.sh) | `./scripts/dev.sh` se poora local project start karo. `--stop` Java aur React rokta hai. `--external-db` apne alag MySQL ke liye hai. |
| [init-local.sh](../scripts/init-local.sh) | Missing local settings, keys aur blank mail file banata hai. Launcher khud ise chalata hai. |
| [view-local.sh](../scripts/view-local.sh) | Running Docker MySQL ki read-only report dekho. [view-local.sql](../scripts/view-local.sql) mein report ki queries hain. |
| [admin.sh](../scripts/admin.sh) | Jab koi admin na ho tab pehla admin select karo. Production ke liye `--production` aur alag local MySQL ke liye `--external-db` lagao. |
| [check.sh](../scripts/check.sh) | Backend, temporary MySQL, frontend build aur browser tests chalao. [Test setup](LOCAL.md#run-the-checks) pehle dekh lo. |

`frontend/` mein `npm ci` packages install karta hai. `npm run dev` sirf frontend chalata hai. API target set na ho to demo khulta hai. `npm run check` frontend ke tests aur build chalata hai. `server/` mein `./mvnw verify` Java tests chalata hai. [Live tests](LOCAL.md#live-browser-tests) ki alag requirements hain aur unse test accounts bante hain.

| Production script | Kab kaam aati hai? |
| --- | --- |
| [init-production.sh](../scripts/init-production.sh) | Naye live server par alag passwords, keys aur private settings banane ke liye |
| [mysql-grants.sql](../scripts/mysql-grants.sql) | Fresh production database mein Java ke MySQL user ko permissions dene ke liye. MySQL ise pehli baar khud chalata hai. |
| [backup.sh](../scripts/backup.sh) | Production database ka encrypted backup banane ke liye. Settings aur keys alag se save karo. |
| [restore.sh](../scripts/restore.sh) | Trusted backup ko alag, khali database mein wapas laane ke liye. Pehle [recovery steps](DEPLOYMENT.md#backup-and-recovery) padho. |

## GitHub aur privacy

Repo private rakhkar bhi login website public chala sakte ho. GitHub par code jaata hai. MySQL volume, login credentials aur signing keys apne paas rakho.

Commit se pehle ye commands chalao.

```sh
git status --short
git diff --cached --name-only
git ls-files -- .local .env
git config --get user.email
```

Pehli command mein badli hui files aayengi. Doosri mein agle commit ke liye select ki hui files dikhengi. Teesri ka result khali hona chahiye. Aakhri command commit wali email dikhati hai.

Personal email chhupani ho to [GitHub email settings](https://github.com/settings/emails) se apna noreply address lo. `git config --local user.email "NOREPLY_ADDRESS"` mein placeholder ki jagah wahi address lagao. Naye clone mein setting dobara check karo.

`.gitignore` pehle se tracked file ya code mein paste hua password nahi chhupati. Galti se key push ho jaaye to sabse pehle us key ko revoke ya rotate karo.

## Deployment ke baad admin access

**Naya production database** alag hota hai. Local admin ki email se wahan pehli baar sign in karoge to role `USER` hoga. Live site par authenticator lagao, wahan ki Account ID copy karo aur production server par `./scripts/admin.sh --production` chalao. [Production admin setup](DEPLOYMENT.md#activate-the-first-admin-and-register-apps) follow karo.

**Purani deployment update kar rahe ho** to wahi database volume aur matching keys rakho. Admin roles database mein hain. Update ke baad users khali dikhen to pehle database aur volume check karo. Purane version ke liye [V5 upgrade](DEPLOYMENT.md#upgrade-an-existing-database) bhi dekh lo.

**Phone kho jaaye** to trusted backup se authenticator restore karo. Recovery code se account mein ja sakte ho. Admin panel ke liye fresh authenticator code lagega. Doosra trusted admin ho to woh identity verify karke tumhe temporary `USER` bana sakta hai. Sign-in aur purana authenticator hatane ke liye alag proofs lagenge. Naya authenticator setup karne ke baad woh dobara admin access de sakta hai.

Agar tum akele admin ho aur authenticator ka backup bhi nahi hai, to automatic unlock ka option nahi hai. Password reset ya setup script se ye check nahi hatega. [Admin recovery](DEPLOYMENT.md#keep-admin-access-recoverable) pehle se padh lo aur backup restore karke dekh lo.
