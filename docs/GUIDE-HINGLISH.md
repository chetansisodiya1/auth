# Chetqn Auth ka practical guide

Maan lo tum Google se sign in karte ho, phir GitHub ko usi account se link karte ho. Ab MySQL mein ek hi account hai aur us tak pahunchne ke do tareeke hain. Us account ka role `ADMIN` hai to dono se wahi admin panel milega. Tumhara email, Google ID ya koi fixed admin password code mein likhna zaroori nahi hai.

**Roz ka kaam** itna hai. Docker Desktop kholo. Project ke main folder mein Terminal kholkar ye chalao.

```sh
./scripts/dev.sh
```

[Sign in](http://localhost:5173/sign-in) karo. [Dashboard](http://localhost:5173/dashboard) tumhare apne account ke liye hai. [Admin panel](http://localhost:5173/admin) mein doosre accounts aur applications manage karte ho. Agar tum pehle se admin ho to setup command repeat karne ki zaroorat nahi hai. Kaam ke baad launcher ke Terminal mein **Ctrl+C** dabao.

| Mujhe kya samajhna hai? | Kahan dekhun? |
| --- | --- |
| IntelliJ se start kaise karun? | [Daily startup](#intellij-se-khud-start-karna) |
| Database mein users kaise dekhun? | [IntelliJ settings](#intellij-mein-mysql-connect-karo) aur [Test Connection errors](#test-connection-fail-ho-to) |
| MySQL local hai to Docker kyon chahiye? | [Docker ka role](#docker-ka-role) |
| Screenshot mein itni files kyon hain? | [Project ke folders aur root files](#project-ke-folders-aur-root-files) |
| Credentials, logs aur database kahan hain? | [Private .local folder](#private-local-folder) aur [MySQL](#1-docker-mein-database-kahan-hai) |
| GitHub par code kaise share karun? | [GitHub aur privacy](#github-aur-privacy) |
| Notes aur Links kya hain? | [Samples folder](#samples-folder) |
| Kaunsi command kab chalani hai? | [Saari scripts](#saari-scripts) |
| IntelliJ ke External Libraries, Scratches, data aur schema kya hain? | [IntelliJ ke sections](#intellij-ke-sections) |
| OTP mail kaise banti hai? | [Email ka safar](#email-ka-safar) |
| Admin kaise banaun ya access kaise recover karun? | [Admin setup](#2-admin-kaise-bante-hain) aur [deployment](#3-deployment-aur-admin-access) |
| Account aur admin pages mein kya milta hai? | [Personal dashboard](#4-personal-dashboard-ka-tour) aur [admin dashboard](#5-admin-dashboard-ka-tour) |

### IntelliJ se khud start karna

1. **Docker Desktop** kholo. Engine running hone tak wait karo.
2. IntelliJ mein **File → Open** se project ka folder kholo. **View → Tool Windows → Terminal** kholo.
3. `ls` chalao. Jahan `scripts`, `server` aur `frontend` ek saath dikhte hain, wahi project root hai. Wahan `./scripts/dev.sh` chalao. Pehli baar dependencies install aur backend build hone mein thoda time lag sakta hai.
4. Terminal mein **Sign in at http://localhost:5173** aaye to [Sign in](http://localhost:5173/sign-in) kholo. Tab khula rakho. Sirf Java class ka green Run dabane se poora setup start nahi hota.
5. **Ctrl+C** ya doosre Terminal mein project root se `./scripts/dev.sh --stop` chalao. Java aur React ruk jayenge. MySQL aur Mailpit abhi bhi available rahenge.

Agar baar-baar type nahi karna to IntelliJ mein **Run → Edit Configurations → + → Shell Script** choose kar sakte ho. Script path mein project ki `scripts/dev.sh` aur working directory mein `My-Oauth` ka poora path choose karo. Mac par interpreter `/bin/bash` hai. Ye optional hai. Agar Shell Script option na dikhe to Terminal wala tareeka use karo.

**Cleanup ke baad kya wapas aayega?** Agle start par `frontend/node_modules/`, `server/target/` aur `.local/dev-server.jar` dobara ban sakte hain. Ye expected hai. Accounts aur passwords phir se set karne ki zaroorat nahi hai.

## Project ke folders aur root files

`My-Oauth/` project ka main folder hai. IntelliJ mein arrow se jo naam expand hota hai woh folder ho sakta hai ya IDE ka virtual section. Naam ke aage dot ho, jaise `.local`, to Finder usually use chhupata hai. **Command + Shift + period** se hidden files dikh sakti hain.

```text
My-Oauth/
├── frontend/      Browser ke pages aur buttons
├── server/        Java code, permissions, emails aur database updates
├── scripts/       Project chalane aur maintain karne ki commands
├── samples/       Do optional websites ka example
├── .local/        Is machine ki private settings aur generated files
├── compose.local.yaml
├── compose.yaml
├── Caddyfile
├── .env.example
├── .gitattributes
├── .gitignore
├── docs/          Local, deployment, architecture aur Hinglish guides
└── README.md      Quick start
```

**Ek login ka example.** Tum browser mein **Sign in** dabate ho. `frontend/` form se request bhejta hai. `server/` credentials aur authenticator check karta hai, phir MySQL mein account aur session dekhkar response bhejta hai. Frontend us response ke hisaab se dashboard dikhata hai. Koi sirf button ka HTML badal de to bhi backend ki permission check hoti hai.

| Root aur docs ki file | Kis kaam ki hai? | Kab kholni hai? |
| --- | --- | --- |
| [.env.example](../.env.example) | Production ke domain, issuer, SMTP host, ports aur config path ka blank example. | Deploy karte waqt private `.env` banane ke liye. Real passwords example mein kabhi mat likho. |
| [.gitattributes](../.gitattributes) | Shell scripts aur Maven wrapper ke liye sahi line endings rakhti hai. | Mac, Linux aur Windows par checkout karte waqt Git ise padhta hai. |
| [.gitignore](../.gitignore) | Git ko batati hai ki kaunsi local keys, logs, dependencies aur builds ko add karna skip kare. | Git use karte waqt. Ye file pehle se tracked secret ko hatati ya encrypt nahi karti. |
| [Caddyfile](../Caddyfile) | Production mein Caddy HTTPS sambhalta hai. `/api`, `/oauth2` jaise requests Java ko jaate hain. Baaki browser ko React ki files milti hain. | Domain ya production routing badalne par. Local mein Vite ye routing karta hai. |
| [compose.local.yaml](../compose.local.yaml) | Mac ke Docker mein MySQL aur Mailpit start karne ki settings, unke ports aur database volume. | Local services samajhne ke liye. React aur Java ko local launcher Mac par chalata hai. |
| [compose.yaml](../compose.yaml) | Production mein MySQL, Java server aur Caddy ke containers, private network, storage aur health checks. | Deployment ke waqt. Ismein demo websites aur Mailpit shamil nahi hain. |
| [README.md](../README.md) | Short introduction, requirements aur main commands. | Project pehli baar kholte waqt. |
| [docs/LOCAL.md](LOCAL.md) | Laptop par setup, Google/GitHub callbacks, Gmail, ports aur troubleshooting. | Local sign-in, email ya startup mein problem aaye. |
| [docs/ARCHITECTURE.md](ARCHITECTURE.md) | Login ke andar kya hota hai, security checks, sessions aur doosri website ko code kaise milta hai. | Backend ki working samajhni ho. |
| [docs/DEPLOYMENT.md](DEPLOYMENT.md) | Live server, domain, HTTPS, production keys, upgrade aur backup/restore. | Production release se pehle. |
| `docs/GUIDE-HINGLISH.md` | Yehi guide. Screen, folder aur command ka connection samjhati hai. | Jab samajh na aaye ki kis kaam ke liye kahan jaana hai. |

`.md` ka matlab Markdown hai. Ye padhne wali files hain. `.yaml` mein service settings hoti hain. `.sh` terminal commands ki file hoti hai. `.sql` database ko di jaane wali instructions hoti hain. Kisi unknown script ya SQL file ko samjhe bina run mat karo.

### Frontend ke andar

| Kahan | Kya milta hai |
| --- | --- |
| [src/main.tsx](../frontend/src/main.tsx), [src/app.tsx](../frontend/src/app.tsx) | React start hota hai. URL aur login status se decide hota hai ki kaunsa page khulega. |
| [src/auth/](../frontend/src/auth/) | Sign-in, signup, email code, forgot password aur two-step verification ke pages. |
| [src/account/](../frontend/src/account/) | Profile, Security, Google/GitHub linking, authenticator aur first-admin activation ka form. |
| [src/admin/](../frontend/src/admin/) | Admin overview, users, applications, sessions, activity aur settings. [applications.tsx](../frontend/src/admin/applications.tsx) mein registration form bhi hai. |
| [src/components/](../frontend/src/components/) aur [src/index.css](../frontend/src/index.css) | Common buttons, inputs, popups, logo, OTP boxes aur light/dark theme. |
| [src/lib/](../frontend/src/lib/) | API requests, form validation, response mein kaunse fields aayenge aur session handle karne ka code. |
| [public/](../frontend/public/) aur [index.html](../frontend/index.html) | Browser ko milne wali static files aur React ka starting HTML. |
| [demo/](../frontend/demo/) | Sirf UI try karne ke liye temporary fake login aur mail. Vite ko backend target ke bina chalane par milta hai. Iska data memory mein rehta hai. |
| [tests/](../frontend/tests/), `playwright*.ts`, `vitest.config.ts` | Automated tests aur unki settings. Playwright browser mein actions karta hai. Vitest chhote code tests chalata hai. |
| [package.json](../frontend/package.json), `package-lock.json`, `node_modules/` | Pehli file packages aur npm commands batati hai. Lockfile exact versions rakhti hai. `npm ci` se packages `node_modules` mein install hote hain. |
| [vite.config.ts](../frontend/vite.config.ts), `tsconfig.json`, `components.json` | Local routing aur build, TypeScript checks aur shadcn/ui component settings. [Frontend .env.example](../frontend/.env.example) sirf API target ka example hai. |
| `eslint.config.js`, `.prettierrc`, `.prettierignore` | Code quality aur formatting ki settings. |
| `dist/`, `test-results/`, `playwright-report/` | Build aur tests ke generated results. Kisi page ko badalna ho to `src/` edit karo. Agli build mein `dist/` dobara banta hai. Test reports mein screenshots ho sakte hain. |
| [Dockerfile](../frontend/Dockerfile) aur `.dockerignore` | Docker ko React build karke Caddy image banane aur unnecessary files skip karne ki instructions. |
| [README.md](../frontend/README.md) aur [API.md](../frontend/API.md) | UI chalane ki guide aur frontend/backend ke request-response ka agreement. |

### Server ke andar

Java code ka base folder [server/src/main/java/me/chetqn/auth/](../server/src/main/java/me/chetqn/auth/) hai. `me.chetqn.auth` Java package ka naam hai. Isliye IntelliJ mein ye folders kabhi ek hi line mein dikhte hain.

| File ya folder | Seedha matlab |
| --- | --- |
| `AuthApplication.java` | Spring Boot ka starting point. |
| `controller/` | URL se request receive karta hai. Jaise `AuthController` signup request leta hai. |
| `dto/` | Request aur response mein kaunse fields honge aur kis format mein honge. |
| `service/` | Kaam ke rules. `RegistrationService` OTP verify karta hai, `EmailService` mail banata hai, `AdminUsers` roles sambhalta hai aur `ApplicationService` website registration karta hai. |
| `entity/` aur `repository/` | `User.java` account ka Java model hai. Repository usse MySQL mein padhne aur save karne ka tareeka deti hai. Kuch services direct SQL bhi use karti hain. |
| `security/` aur `config/` | Login rules, authenticator codes, rate limits, provider configuration, signing keys aur protected routes. |
| `exception/` | Error aane par browser ko safe message aur sahi HTTP status bhejne ka code. |
| [src/main/resources/](../server/src/main/resources/) | Common, local aur production properties. Real secrets private settings se load hote hain. |
| [db/migration/](../server/src/main/resources/db/migration/) | Flyway ki numbered SQL files. Startup par pending versions apply hote hain. Purani applied file edit karne se checksum fail ho sakta hai. Naya schema change agle version mein aata hai. |
| [templates/](../server/src/main/resources/templates/) aur [mail/](../server/src/main/resources/mail/) | Inbox mein jaane wale HTML aur plain text messages, saath mein embedded CA logo. |
| [src/test/](../server/src/test/) | Java aur alag temporary MySQL par automated tests. |
| [pom.xml](../server/pom.xml), `mvnw`, `mvnw.cmd`, `.mvn/` | Maven dependencies, Java version aur build settings. Mac/Linux par `./mvnw`, Windows par `mvnw.cmd`. |
| `target/` | Maven ka generated code, test reports aur run hone wali `chetqn-auth.jar` file. Main Java code `src/` mein hota hai. |
| [Dockerfile](../server/Dockerfile) aur `.dockerignore` | Production Java container banane aur build ke liye zaroori files chunne ki instructions. |

## Private .local folder

`.local/` tumhare Mac par is project ki private working directory hai. Yahan settings bhi hain aur dobara ban sakne wali files bhi hain. **Pura folder delete ya share mat karna.** Koi editor mein project ZIP banaye to is folder ko exclude karna. Git ignore hone ka matlab encryption nahi hota.

| Naam | Kaam aur dhyan rakhne wali baat |
| --- | --- |
| `dev.env` | Local database ka port, schema, username, passwords, `AUTH_MASTER_KEY`, signing key ka path aur local issuer. Master key se authenticator secrets protect hote hain. File kho jaaye to purane database ka login toot sakta hai. |
| `signing.pem` | Chetqn Auth ki private signing key. Doosri apps token ki signature public key se verify karti hain. Private file kisi app ko mat dena. |
| `providers.env` | Google aur GitHub ke Client ID aur Client Secret. Ye **Continue with Google/GitHub** ke liye hain. Inhe backend padhta hai. |
| `mail.env` | Local Gmail ka `GMAIL_ADDRESS` aur 16-character `GMAIL_APP_PASSWORD`. Dono blank hone par Mailpit use hota hai. Gmail ka normal login password yahan mat daalna. Badlav ke baad launcher restart karo. |
| `dev-server.jar` | Backend ki compiled copy. Launcher har start par Maven se build karke fresh copy banata hai. JAR ko edit mat karo. |
| `dev.pid`, `dev.stop` | Launcher chal raha ho to uska process number aur stop karne ka signal. Ye files kaam ke hisaab se aati-jaati hain. Stop ke liye command use karo. |
| `*.log`, `*.pull`, `*.checksum` | Future mein tests ya downloads ke baad ye records aa sakte hain. Logs mein private details ho sakti hain. Database inse alag hai. |
| `backups/` | Database ke encrypted backups. Backup aur uski private key ko alag secure jagah rakho. Daily backup ke liye schedule alag se configure karna padta hai. |
| `production/` | Default production setup banane par hi aata hai. Ismein production ke alag secrets aur keys hote hain. Local files live server par copy karne ki zaroorat nahi hai. |

**Real users kahan hain?** Docker ke MySQL volume mein. `.local/dev.env` mein us database tak pahunchne ki settings hain. Folder dobara banane se purana password ya master key wapas nahi aayegi.

## GitHub aur privacy

Repository **Private** rakhkar bhi website public chala sakte ho. Deployment server ko [read-only access](DEPLOYMENT.md#before-starting) de sakte ho. Production ki keys usi server par alag se banao.

Commit se pehle project ke Terminal mein ye checks chalao.

```sh
git config --get user.email
git diff --cached --name-only
git ls-files -- .local .env
```

Pehli command se commit wali email dikhegi. Personal email chhupane ke liye [GitHub email settings](https://github.com/settings/emails) se apna `@users.noreply.github.com` address lo aur is repository mein `git config --local user.email "NOREPLY_ADDRESS"` chalao. `NOREPLY_ADDRESS` ki jagah apna asli noreply address paste karo. Naye clone mein ye local setting phir se karni pad sakti hai.

Doosri command mein agle commit ki files dikhti hain. Teesri ka output khaali hona chahiye. `.env.example` mein sirf sample values rakho. Kisi secret ko source code mein paste kar doge to `.gitignore` use rok nahi sakti. Private repo mein bhi kabhi secret push ho jaaye to pehle woh credential revoke ya rotate karo.

## Samples folder

[samples/apps.mjs](../samples/apps.mjs) mein **Notes** aur **Links** naam ki do chhoti demo websites ka Node.js code hai. Inse future mein check kar sakte ho ki Notes par sign in karne ke baad Links bhi wahi central login use kar paati hai ya nahi.

- `samples/package.json` aur `package-lock.json` mein unki commands aur packages hain. `samples/node_modules/` installed dependencies hain.
- Notes ka local port `9101` hai aur Links ka `9102`. Inki apni temporary sessions memory mein rehti hain.
- Sirf folder hone se koi website register nahi hoti. `./scripts/dev.sh` bhi inhe start nahi karta. Production mein inki zaroorat nahi hai.
- Jab chaaho tab tum khud admin panel se application register kar sakte ho. Sample apps chalani hon to [optional steps](LOCAL.md#optional-sample-apps) follow karo.

**Teen alag cheezein yaad rakho.** `frontend/demo/` mein bina Java backend ke UI test hoti hai. `samples/` doosri websites ke examples hain. **Admin → Applications** real registration list hai jo MySQL se aati hai.

## Saari scripts

Project root se commands chalti hain. Daily use mein pehli do commands aur kabhi-kabhi database report kaafi hain.

| Script ya command | Kab aur kya hota hai |
| --- | --- |
| [`./scripts/dev.sh`](../scripts/dev.sh) | Daily start. Missing local settings banata hai, Docker mein MySQL aur Mailpit start karta hai, Java build karta hai aur React ko actual backend se jodta hai. Pending Flyway migrations startup par chal sakti hain. |
| `./scripts/dev.sh --stop` | Doosre Terminal se local Java aur Vite processes band karta hai. MySQL aur Mailpit available rehte hain. |
| `./scripts/dev.sh --external-db` | Sirf tab jab tumne jaan-boojhkar apna alag MySQL configure kiya ho. Docker mein sirf Mailpit start karega. Java selected database par migrations chala sakta hai, isliye pehle target verify karo. |
| [`./scripts/init-local.sh`](../scripts/init-local.sh) | `dev.sh` khud chalata hai. Missing development settings, master key, signing key aur mail settings ki blank file taiyar karta hai. Google/GitHub credentials alag se dene hote hain. |
| [`./scripts/view-local.sh`](../scripts/view-local.sh) | Running local Docker database ki read-only report. Counts, accounts, linked providers, 2FA status, sessions, apps aur recent activity dikhata hai. Output mein email ho sakte hain. |
| [`scripts/view-local.sql`](../scripts/view-local.sql) | Report ke andar ki paanch `SELECT` queries. Inhe Workbench ya IntelliJ ke connected SQL console mein ek-ek karke bhi chala sakte ho. |
| [`./scripts/admin.sh`](../scripts/admin.sh) | Jab database mein **zero admins** hon tab pehla admin nominate karta hai. `--production` live Compose ke liye aur `--external-db` alag development MySQL ke liye hai. Baaki admins website se bante hain. |
| [`./scripts/check.sh`](../scripts/check.sh) | Java tests, alag temporary MySQL, frontend lint, unit tests, build aur desktop/mobile browsers ke tests. Normal local users ki list mein test users nahi jodta. |
| `./scripts/check.sh --live` | Upar ke tests ke baad running backend, inbox aur registered samples par real signup karta hai. **Us database mein test users banenge.** Sirf disposable setup aur Mailpit ke saath use karo. |
| [`./scripts/init-production.sh`](../scripts/init-production.sh) | Fresh deployment ke passwords, master key, signing key aur private properties taiyar karta hai. Purani directory overwrite nahi karta. Ye khud deployment nahi karta. |
| [`scripts/mysql-grants.sql`](../scripts/mysql-grants.sql) | Fresh production volume par MySQL image ek baar chalati hai. Java ke database user ko SQL permissions deti hai. Website par kisi ko admin banane ke liye iska use nahi hota. Existing server par manually mat chalao. |
| [`./scripts/backup.sh`](../scripts/backup.sh) | Production Compose database ka compressed, encrypted backup. Verified GPG public key chahiye. Short-lived sessions, OTP aur reset tokens skip hote hain. Configuration aur keys alag se preserve karo. |
| [`./scripts/restore.sh <archive>`](../scripts/restore.sh) | Trusted production backup ko alag, khali recovery database mein import karta hai. Existing tables ya running server milne par rukta hai. Ye normal startup ka hissa nahi hai. [Recovery guide](DEPLOYMENT.md#backup-and-recovery) dekho. |

**Mac par local services bhi rokni hon** to pehle `./scripts/dev.sh --stop`, phir `docker compose --env-file .local/dev.env -f compose.local.yaml stop` chalao. Database volume bacha rahega.

### npm aur Maven ki commands

IntelliJ mein **npm Scripts** dikhe to woh [frontend/package.json](../frontend/package.json) ki commands hain. Inhe `frontend/` ke Terminal mein chalate hain. Daily real signup aur admin testing ke liye project root wala `./scripts/dev.sh` sabse seedha hai.

| Command | Kya karti hai |
| --- | --- |
| `npm ci` | Lockfile ke versions se packages dobara install karta hai. Maujooda `node_modules/` replace hota hai. |
| `npm run dev` | Sirf Vite start karta hai. `AUTH_API_TARGET` set na ho to UI demo mode mein chalegi. |
| `npm run build`, `npm run preview` | Pehli command TypeScript check karke production files banati hai. Doosri pehle se bani files locally serve karti hai. |
| `npm run typecheck`, `npm run lint` | TypeScript types aur code quality check karte hain. |
| `npm test`, `npm run test:e2e` | Chhote Vitest tests aur alag se desktop/mobile browser tests. |
| `npm run check` | Lint, unit tests, build aur browser tests ek saath chalata hai. |
| `npm run test:live` | Running Java backend aur dono samples ke saath test karta hai. Database mein test users ban sakte hain. |
| `npm run format` | Prettier se files ka format badalta hai. Is command se files edit hoti hain. |

`server/` ke andar `./mvnw verify` Java build aur tests ke liye hai. `./mvnw spring-boot:run` ke liye database aur private environment pehle taiyar karna padta hai. [Local guide](LOCAL.md#run-components-separately) mein poore steps hain. `samples/` ke andar `npm start` sirf registered example websites chalata hai.

## IntelliJ ke sections

**External Libraries** aur **Scratches and Consoles** IntelliJ ke apne sections hain. IDE unhe project ke source folders ke saath dikhata hai.

| IntelliJ mein naam | Matlab |
| --- | --- |
| **External Libraries** | JDK aur Maven se aayi Spring Boot, MySQL driver jaise packages ka reference. Kisi class ka code dekhna ho to yahan se open kar sakte ho. Java dependency badalni ho to `server/pom.xml` dekho. |
| **Scratches and Consoles** | Project files ke bahar chhote notes, experiments, scratch files aur SQL consoles. Connected console mein chalayi gayi query selected real database ko affect kar sakti hai. |
| **Extensions → Database Tools and SQL** | IntelliJ ki database plugin ko customize karne wale scripts aur settings. |
| **data** | Table ke query results ko CSV, JSON ya doosre text formats mein export karne ke helpers. Actual users dekhne ke liye Database tool window kholo. |
| **schema** | Database ke structure se table definitions aur SQL banane ya export karne wale helpers. |
| **schema.layouts** | Schema ka SQL files aur folders mein kaise organize hoga, uske layout rules. Isse Docker volume ka path nahi badalta. |

### IntelliJ mein MySQL connect karo

**Database** window mein **+** se tum apna connection save karte ho. Server aur schema pehle se Docker mein hain. Ek hi database ko Workbench, IntelliJ aur backend teenon dekh sakte hain.

1. Docker Desktop mein **Containers → chetqn-auth-local → mysql** running hona chahiye. Agar band hai to project se `./scripts/dev.sh` ya [sirf MySQL wali command](#terminal-se-ek-command) chalao.
2. IntelliJ mein **View → Tool Windows → Database** kholo. Agar window hi nahi hai to **Settings → Plugins → Installed** mein **Database Tools and SQL** check karo.
3. **+ → Data Source → MySQL** chuno. **General** tab mein ye fields bharo. Ye normal TCP connection hai. SSH tunnel ki zaroorat nahi hai.

| Field | Kya bharna hai |
| --- | --- |
| Name | `Chetqn Auth Local` |
| Host | `127.0.0.1` |
| Port | `3307` |
| Authentication | User & Password |
| User | `chetqn_user` |
| Password | Project ki private `.local/dev.env` file mein `DB_PASSWORD=` ke baad ki value. Sirf value copy karo. |
| Database | `chetqn_auth` |
| URL | `jdbc:mysql://127.0.0.1:3307/chetqn_auth` |

4. Password ko password field mein hi rakho. URL mein password mat likho. `MYSQL_ROOT_PASSWORD`, Google password, Gmail App Password aur website ka login password yahan mat use karo.
5. **Download missing driver files** dikhe to download hone do. Driver ek library hai jisse IntelliJ MySQL se baat karta hai. **Test Connection → Apply → OK** karo. Sirf records dekhne ke liye **Options → Read-only** select kar sakte ho.
6. Connection ke **Schemas** tab mein `chetqn_auth` select karo. **Apply** karke Database window mein **Refresh** karo. Connection ke neeche **chetqn_auth → Tables → users** dikhega. Iske `account_role` column se admin ya normal user ka pata chalta hai.

**Pehli safe query.** Data source par right-click karke **New → Query Console** kholo. Neeche ki queries ko ek-ek karke select karo aur Mac par **⌘ + Enter** dabao. Database mein koi change nahi hoga.

```sql
SELECT DATABASE() AS selected_database, VERSION() AS mysql_version, @@port AS internal_port;

SELECT account_role, COUNT(*) AS accounts
FROM chetqn_auth.users
GROUP BY account_role;

SELECT full_name, email, account_role, enabled
FROM chetqn_auth.users
ORDER BY created_at DESC
LIMIT 50;
```

Pehli query mein `internal_port = 3306` aana sahi hai. Woh MySQL se pooch rahi hai ki container ke andar uska port kya hai. IntelliJ ke connection form mein Mac ka port **3307** hi rakho. Aakhri query personal details dikhaati hai. Output private rakho. Aur reports ke liye [view-local.sql](../scripts/view-local.sql) hai.

### Test Connection fail ho to

| Message ya problem | Pehla check |
| --- | --- |
| Connection refused, timeout ya Communications link failure | Docker Desktop running hai? Project mein `docker compose --env-file .local/dev.env -f compose.local.yaml ps` chalao. MySQL healthy aur `127.0.0.1:3307->3306/tcp` expected hai. |
| Access denied for user | Username aur port confirm karo. IntelliJ ya Workbench se purana saved password clear karke isi project ka `DB_PASSWORD` paste karo. `DB_PASSWORD=` mat paste karna. Password ko guess karke file mein change mat karo. |
| Driver missing ya driver download failed | **Download missing driver files** try karo. Agar download fail ho to **Data Sources and Drivers → Drivers** mein MySQL ki alag copy bana ke **Driver Files → + → Custom JARs** se apni local MySQL Connector/J JAR choose kar sakte ho. Mac file chooser mein **⌘ + Shift + G** dabao. `~/.m2/repository/com/mysql/mysql-connector-j/` mein version folder ke andar `mysql-connector-j-<version>.jar` select karo. `sources` ya `javadoc` wali file mat lo. Driver class `com.mysql.cj.jdbc.Driver` hai. |
| Public Key Retrieval is not allowed | MySQL driver current rakho aur SSL ko disable mat karo. Is local setup par URL `jdbc:mysql://127.0.0.1:3307/chetqn_auth?sslMode=REQUIRED` TLS ke saath kaam karta hai. |
| Unknown database ya tables nahi dikh rahe | Port, database spelling aur **Schemas** selection dobara check karo. Project pehli baar bilkul fresh ho to Java startup par Flyway tables banata hai. Existing setup mein naya database mat banao. |
| Database report chalti hai lekin Test Connection fail hai | Report container ke andar se chalti hai. IntelliJ Mac ke port, Java driver aur saved password par depend karta hai. Neeche wala Mac test chalao. |

Agar MySQL command line installed hai to **Terminal** mein yeh Mac se Docker tak ka test hai. Password prompt par `DB_PASSWORD` ki value do. Type karte waqt characters screen par nahi dikhte. Password command mein mat likho.

```sh
mysql --protocol=TCP -h 127.0.0.1 -P 3307 -u chetqn_user -p --ssl-mode=REQUIRED chetqn_auth -e "SELECT DATABASE(), VERSION(), @@port;"
```

Agar yeh test pass hai aur IDE ab bhi fail ho to sirf error ki pehli line aur error number note karo. Logs, connection URL mein credentials ya password share mat karo. Database reset karne ki zaroorat nahi hai.

## Email ka safar

1. Browser mein **Create account** dabane par [credentials.tsx](../frontend/src/auth/credentials.tsx) form `/api/auth/register` ko bhejta hai.
2. [RegistrationService.java](../server/src/main/java/me/chetqn/auth/service/RegistrationService.java) six-digit code banwata hai. MySQL ki `email_verifications` table mein temporary registration aur code ka protected digest rehta hai. Abhi permanent account nahi bana.
3. Database change successfully save hone ke baad [EmailService.java](../server/src/main/java/me/chetqn/auth/service/EmailService.java) mail taiyar karta hai. [layout.html](../server/src/main/resources/templates/layout.html) mein brand aur common design hai. [verify.html](../server/src/main/resources/templates/verify.html) mein code, expiry aur safety tip hain. [ca.png](../server/src/main/resources/mail/ca.png) email ke andar hi jaata hai.
4. SMTP server mail deliver karta hai. Local Gmail configured hai to recipient ke inbox mein aayegi. Dono mail settings blank hain to [Mailpit](http://127.0.0.1:8025) mein aayegi. HTML support na ho to [plain text](../server/src/main/resources/templates/verify.txt) milega.
5. [verify.tsx](../frontend/src/auth/verify.tsx) browser mein address, code ke boxes, local expiry time aur resend button dikhata hai. Default code 10 minute tak valid hai. 30 seconds ke baad resend karoge to is registration ka purana code replace ho jayega. Latest email use karo.
6. Code sahi hone par permanent `users` row banti hai. Password reset ki apni [HTML](../server/src/main/resources/templates/reset.html) aur [text](../server/src/main/resources/templates/reset.txt) files hain. Usmein single-use link 15 minute tak valid hota hai.

**Email OTP aur authenticator alag hain.** Signup OTP se email address verify hota hai. Admin panel apne phone ki authenticator app ka fresh 6-digit code maangta hai. Ye code phone par banta hai aur lagbhag har 30 seconds mein badalta hai. Iske liye email ka wait mat karo.

## 1. Docker mein database kahan hai?

### Docker ka role

**Tumhara database abhi bhi isi Mac par local hai.** MySQL database chalane wala software hai. Docker Desktop us MySQL ko Mac par ek alag environment mein chalata hai. Is project ke liye cloud ya internet par koi database banane ki zaroorat nahi padi.

- **Image** ready software ki copy hai. [compose.local.yaml](../compose.local.yaml) mein `mysql:9.7.0` likha hai taaki har baar ek hi MySQL version chale.
- **Container** us image se chalta hua MySQL server hai. Iska project naam `chetqn-auth-local` aur service naam `mysql` hai.
- **Volume** data ke liye alag storage hai. `chetqn-auth-local_dev-db` container ke `/var/lib/mysql` se juda hua hai. Docker Desktop Mac par ise apni Linux VM mein manage karta hai. Finder se in files ko edit karna safe nahi hai.
- **Database ya schema** MySQL ke andar tables ka group hai. Iska naam `chetqn_auth` hai. Ismein `users` aur `social_accounts` jaise tables hote hain.
- **Port** connection ka number hai. Compose mein `127.0.0.1:3307:3306` ka matlab hai ki sirf is Mac se `3307` par aayi baat Docker ke andar MySQL ke `3306` tak jayegi.

```text
Mac par browser → React (5173) → Spring Boot (8080) ─┐
Mac par IntelliJ ya MySQL Workbench ──────────────────┤
                                                     ↓
                                          127.0.0.1:3307
                                                     ↓
                                     Docker mein mysql:3306
                                                     ↓
                                        chetqn_auth → users
                                                     ↓
                                chetqn-auth-local_dev-db volume
```

**Seedha Mac wala MySQL bhi use ho sakta hai.** Usmein alag schema aur user banana, permissions dena aur MySQL version manage karna tumhe karna padta. Docker mein is project ke credentials aur data doosre projects se alag rehte hain. Mac par pehle se chal raha MySQL apne `3306` par reh sakta hai. Version aur setup doosri machine par repeat karna bhi aasaan hai. Docker Desktop chalu rakhna aur uski memory/disk use hona iska kharcha hai.

**Pehli baar aur agli baar mein farq.** Khali volume par MySQL image database aur DB user banati hai. Spring Boot ka Flyway usmein tables banata hai. Agli baar existing volume lagta hai, purane accounts milte hain aur sirf pending migrations chalti hain. Sirf `dev.env` ka password badalne se existing database ka password nahi badalta. Port ko `3306` karne se purane accounts doosre MySQL mein copy nahi honge.

**Kaun sa kaam data ko affect karta hai?**

| Tum kya karte ho | Kya hota hai |
| --- | --- |
| `./scripts/dev.sh --stop` | React aur Java rukte hain. IntelliJ se running MySQL dekh sakte ho. |
| `docker compose --env-file .local/dev.env -f compose.local.yaml stop` | MySQL aur Mailpit bhi rukte hain. Volume rehta hai. |
| Agli baar Docker Desktop khol kar `./scripts/dev.sh` | Wahi volume use hota hai. Normal login karo. |
| IntelliJ mein saved data source remove karte ho | Sirf IDE ki connection settings hatengi. SQL se table drop karna alag operation hai. |
| Docker Desktop se volume delete ya factory reset karte ho | Database ke accounts aur unka data kho sakta hai. Aise steps ko connection problem ka fix mat samajhna. |
| Project doosre Mac par copy karte ho | Source ke saath Docker volume automatically nahi aata. Existing accounts ke liye database backup aur matching keys chahiye. |

### Local services

Local development mein [dev.sh](../scripts/dev.sh) React aur Spring Boot ko Mac par chalata hai. [compose.local.yaml](../compose.local.yaml) Docker mein MySQL aur Mailpit chalata hai. Mailpit local test emails ke liye hai. Gmail configured ho to backend Gmail SMTP use karta hai.

| Hissa | Kaam |
| --- | --- |
| React, `localhost:5173` | Browser mein login form, dashboard aur admin panel dikhata hai. |
| Spring Boot, `127.0.0.1:8080` | Login, permissions aur database queries handle karta hai. Browser se direct MySQL connection nahi hota. |
| Mac, `127.0.0.1:3307` | Workbench aur local backend isi address par Docker wale MySQL se connect hote hain. |
| MySQL container, port `3306` | Docker ke andar database server yahan sunta hai. Mac ka apna port `3306` alag hai. |
| Schema `chetqn_auth` | Is project ke tables ka group hai. Flyway app startup par [migrations](../server/src/main/resources/db/migration/) se tables banata aur update karta hai. |
| Volume `chetqn-auth-local_dev-db` | Docker is persistent storage ko container mein `/var/lib/mysql` par jodta hai. Restart ya container recreate karne par wahi volume lagne se data bacha rehta hai. |

Docker Desktop mein **Containers → chetqn-auth-local → mysql** se running status aur port dekho. **Volumes** mein storage dikhegi. Table ke records dekhne ke liye neeche ke do tareekon mein se koi ek use karo.

### Terminal se ek command

Mac par Docker Desktop running ho aur local MySQL chalu ho. Project folder mein chalao.

```sh
./scripts/view-local.sh
```

Ye [report](../scripts/view-local.sh) read-only MySQL session mein chalti hai. Pehli line mein total counts dekho. Uske baad latest 50 accounts, session wale 50 accounts tak, latest 50 registered apps aur latest 15 activity events milte hain. Khali section terminal mein skip ho sakta hai. Names aur email private rakho.

Agar local database band hai, sirf MySQL start karne ke liye project folder se ye chalao.

```sh
docker compose --env-file .local/dev.env -f compose.local.yaml up -d --wait mysql
```

Puri local app ke liye `./scripts/dev.sh` use karo. Normal shutdown ke liye `./scripts/dev.sh --stop` se frontend aur backend rukte hain. Docker ke MySQL aur Mailpit chalte rehte hain. **Docker volume delete karne ya Compose mein `down -v` chalane se database ka data ja sakta hai.**

### MySQL Workbench se tables dekho

1. Workbench kholo. **MySQL Connections → +** mein naya connection banao. Existing MySQL connection ki settings mat badlo.
2. Name `Chetqn Auth Local`, method **Standard TCP/IP**, hostname `127.0.0.1`, port `3307`, username `chetqn_user` aur default schema `chetqn_auth` rakho.
3. Password ke liye apne private editor mein `.local/dev.env` ki sirf `DB_PASSWORD` wali value use karo. Mac Finder mein hidden files dekhne ke liye **Command + Shift + period** dabao. File, password aur screenshot private rakho.
4. **Test Connection → OK** ke baad connection kholo. **Schemas → chetqn_auth → Tables** expand karo.
5. **File → Open SQL Script** se [view-local.sql](../scripts/view-local.sql) kholo. Cursor kisi ek query ke andar rakhkar **Command + Return** dabao. Neeche Result Grid mein rows dikhenge. Puri file mein sirf `SELECT` queries hain.

Workbench mein application user ko write permissions bhi hain. Reports ke liye supplied queries use karo. Workbench 8 se MySQL 9.7 par version warning aa sakti hai. Agar connection mein issue ho to Terminal wali report use karo.

### Kaunsa table kya batata hai?

| Table | Matlab |
| --- | --- |
| `users` | Har verified account ki ek row. `account_role` permission batata hai aur `enabled` se pata chalta hai ki login allowed hai ya account blocked hai. |
| `social_accounts` | Google ya GitHub ki verified identity kis user se judi hai. Do rows ek hi user ki ho sakti hain. |
| `two_factor_credentials`, `recovery_codes` | Authenticator ka encrypted secret aur unused recovery codes ke protected records. Dashboard bache hue codes ki ginti dikhata hai. |
| `SPRING_SESSION` | Browser sessions. Guest session bhi ho sakta hai. Admin count mein sirf signed-in, valid accounts ke unexpired sessions gine jaate hain. |
| `admin_setup` | Pehle admin ki temporary setup key ka digest, Account ID aur expiry. Activation ke baad row hat jaati hai. Permanent role `users.account_role` mein rehta hai. |
| `managed_applications`, `oauth2_registered_client` | Pehla admin registry hai, doosre mein OAuth configuration hoti hai. Sign-in ke liye dono ka matching record aur enabled status chahiye. |
| `activity_events` | Sign-in aur admin actions ki history. Deleted account ka purana event bacha ho to uska naam `Unidentified user` dikh sakta hai. |

## 2. Admin kaise bante hain?

Do roles hain. **USER** apna account manage karta hai. **ADMIN** apne account ke saath sab users, administrators, apps, sessions aur activity bhi manage kar sakta hai. Kisi ka email code mein fix nahi hai. Role database ki `users.account_role` field mein save hota hai.

### Jab database mein pehla admin banana ho

1. [User.java](../server/src/main/java/me/chetqn/auth/entity/User.java) har naye verified account ko `USER` deta hai. Pehle signup karne wale ko bhi yahi milta hai.
2. Normal sign-in karo. **Security → Authenticator app → Set up** complete karo. Aath recovery codes private jagah save karo. Usi page par **Account ID** copy karo.
3. Server ke Terminal mein [`./scripts/admin.sh`](../scripts/admin.sh) chalao. Script dekhegi ki koi admin pehle se to nahi hai. Account ID daalne par us active account ke liye 10 minute ki single-use key milegi. Database mein key ka digest store hota hai.
4. Website ka **Security** page refresh karo. **Activate admin access** mein terminal wali key aur phone ka fresh authenticator code do. [AdminAccess.java](../server/src/main/java/me/chetqn/auth/service/AdminAccess.java) recent login aur dono proofs verify karta hai. Ab role `ADMIN` save hota hai.
5. Panel pehli baar unlock hota hai. Agli baar normal login ke baad **Admin panel** ke liye fresh code lagega. 15 minute baad ya **Lock** dabane se panel band ho jaata hai. Role phir bhi `ADMIN` rehta hai. Sensitive changes ke liye naya code lagta hai.

Agar database ko purane version se V5 par update kiya hai to pehle se administrative access rakhne wale accounts automatically `ADMIN` ban jaate hain. Usi Google, GitHub ya email login se dobara sign in karo. Setup script ki zaroorat nahi hai. Purani migration files aur audit history mein `OWNER` naam dikh sakta hai. Woh purane setup ka record hai. Aaj ke active roles sirf `ADMIN` aur `USER` hain. Applied migration files ko edit mat karo.

### Jab doosra admin banana ho

Maan lo Riya ne apni email se signup kar liya. Pehle woh **Security → Authenticator app → Set up** complete karegi. Tum **Admin panel → Users** mein uski email search karo. Uska account kholo. **Manage access** ke andar **Grant admin access** dabao. Agar authenticator abhi bhi off dikh raha hai to **Check again** dabao. Confirm karte waqt **tumhare** phone ka code chahiye. Riya apna code kisi se share nahi karegi.

Riya ke purane sessions khatam ho jayenge. Dobara sign in karne par usko bhi Admin panel milega. Ab tum dono ke paas barabar permissions hain. **Riya tumhara admin access bhi hata sakti hai.** Sirf trusted person ko admin banao.

- Doosre admin ko normal user banane ke liye **Users → unka account → Remove admin access** use karo. Account aur linked logins bache rahenge.
- Kisi admin ko block karna ho to pehle uska admin access hatao. Phir **Block account** option milega.
- Khud ko admin panel se demote ya block nahi kar sakte. Isse aakhri admin ka access galti se nahi hatega.

## 3. Deployment aur admin access

**Fresh production database** ka volume alag hai. Local admin wali email se production mein pehli baar login karoge to wahan bhi shuru mein `USER` banoge. Backend production ke private Docker network mein `mysql:3306` se connect hota hai. Public internet par database port kholne ki zaroorat nahi hai.

1. [Deployment guide](DEPLOYMENT.md) ke hisaab se domain, HTTPS, mail aur Google/GitHub callbacks configure karo. Production website se login karo, authenticator enable karo aur production wali Account ID copy karo.
2. Production server par SSH se login karo. Usi project folder mein `./scripts/admin.sh --production` chalao.
3. Account ID do. **Security** refresh karke **Activate admin access** mein 10 minute wali private key aur fresh authenticator code do. Local aur production ki authenticator entries ko pehchanne layak alag naam do.
4. Admin panel kholo. Baaki admins khud **Users** page se banao.

**Existing deployment** update karte waqt wahi database volume aur matching configuration rakho. Purane restricted MySQL installation ko V5 upgrade se pehle [ek specific permission](DEPLOYMENT.md#upgrade-an-existing-database) ki zaroorat pad sakti hai. Restore mein purana `AUTH_MASTER_KEY`, signing key aur matching configuration chahiye. [Backup aur restore](DEPLOYMENT.md#backup-and-recovery) alag environment mein test karo.

| Problem | Kya check karna hai |
| --- | --- |
| Admin panel nahi dikh raha | Sahi domain aur account confirm karo. Role change ke baad dobara login karo. Fresh production mein first admin activation baaki ho sakti hai. |
| Admin setup is closed | Us database mein admin pehle se hai. Usi account se sign in karo ya kisi existing admin se access lo. |
| Activate admin access nahi dikha | Sahi server aur Account ID, authenticator, recent login aur 10 minute ki deadline check karo. Sahi account mein Security refresh karo. Zero admins hon tabhi nayi nomination possible hai. |
| Code reject hua | Phone aur server ka time sync check karo. Sahi authenticator entry ka agla code use karo. Ek accepted code dobara use nahi hota. |
| Phone kho gaya | Encrypted authenticator backup se entry recover karo. **Use a recovery code** se normal sign-in ho sakta hai. Admin unlock ke liye phir bhi fresh authenticator chahiye. |
| Doosra trusted admin available hai | Identity independently verify karke woh tumhe `USER` bana sakta hai. Tum bache hue recovery codes se sign in aur lost authenticator disable kar sakte ho. Dono steps ke liye alag proof chahiye. Naya authenticator set up karne ke baad woh tumhe phir se admin bana sakta hai. |
| Sirf tum admin ho aur authenticator ka backup bhi kho gaya | Abhi self-service admin unlock bypass nahi hai. Password reset ya setup script se 2FA nahi hatega. Verified server-side recovery chahiye. Pehle se authenticator backup ka restore test karo. |
| Update ke baad users khali ya sabke codes fail | Sahi database volume, host, server clock aur original master key verify karo. Volume wipe ya keys regenerate mat karo. |

## 4. Personal dashboard ka tour

[Overview](http://localhost:5173/dashboard) aur [Security](http://localhost:5173/security) har signed-in user ke apne account ke liye hain.

| Control | Iska kaam |
| --- | --- |
| **Edit profile** | Naam aur profile photo badalna. Email ke paas tick verification batata hai. |
| **Last sign-in** | Current browser session ka device aur login time. Manage sessions se current session ki detail khulti hai. |
| **Set password / Change password** | Social login se bane account ko email-password login bhi de sakte ho. Existing password badalne ke liye current password lagta hai. |
| **Authenticator app** | Login ke baad six-digit verification. Normal users ke liye optional. Admin ke liye required. |
| **Recovery codes** | Setup par 8 single-use codes milte hain. Baad mein sirf remaining count dikhta hai. **Regenerate** se purane codes invalid hote hain. |
| **Connected accounts** | Apne existing account mein matching verified email wala Google ya GitHub login jodna. Provider verification aur **Confirm link** dono chahiye. |
| **Account ID** | Permanent account identifier. First admin setup aur support ke liye useful hai. |
| **Sign out / Sign out everywhere** | Pehla current Chetqn session khatam karta hai. Doosra tumhare saare Chetqn sessions khatam karta hai. Connected website ka apna login uske rules ke hisaab se expire hota hai. |
| **Admin panel / theme** | Admin link sirf admin ko dikhta hai. Sun aur moon se light/dark mode badalta hai. |

## 5. Admin dashboard ka tour

| Page | Yahan kya milega |
| --- | --- |
| [Overview](http://localhost:5173/admin) | Total accounts, aaj ke registrations, active sessions, enabled apps, pichhle 14 din ka registration graph, linked Google/GitHub counts, authenticator count, blocked users aur recent activity. Din UTC ke hisaab se badalta hai. |
| [Users](http://localhost:5173/admin/users) | Naam, email ya ID se search. Active, blocked ya administrators filter. Profile mein account creation, last login, sign-in methods, authenticator aur sessions. Admin regular user ko block, unblock ya sign out kar sakta hai. Block karne par data rehta hai. Har admin doosron ko admin bana sakta hai aur unka admin access hata sakta hai. |
| [Applications](http://localhost:5173/admin/applications) | Trusted websites register, edit, enable, disable aur client secret rotate karna. Disable se naya login rukta hai. Secret rotate karne par app ke backend mein naya secret update karo. |
| [Active sessions](http://localhost:5173/admin/sessions) | Accounts ke signed-in devices, login time aur last activity. **Revoke** se permission ke andar ek selected session band karo. Ek user ke kai sessions ho sakte hain. |
| [Activity](http://localhost:5173/admin/activity) | Login, failed attempts, security, role aur app changes ko event type se filter karo. History lagbhag 90 din rehti hai. |
| [Settings](http://localhost:5173/admin/settings) | Issuer tumhare auth server ki identity hai. Discovery URL se app ko login endpoints milte hain. Public signing keys se app token ki signature verify karti hai. Google, GitHub, email mode aur admin timeout ka status bhi dikhta hai. Actual passwords aur secret keys server par rehti hain. |

### Nayi website kis jagah jodoge?

Maan lo kal tum ek Notes website banate ho. [Register application](http://localhost:5173/admin/applications/new) par uska naam, website, exact callback URL, optional logo aur required data permissions do. Callback woh route hai jahan login ke baad Auth user ko wapas bhejta hai. `openid` identity ke liye hai, `profile` se current backend naam bhejta hai aur `email` se verified email milta hai.

Apne authenticator se confirm karne par Client ID aur ek baar dikhne wala Client Secret milega. Website ke private backend mein issuer, ID, secret aur matching callback configure karo. Registration ke baad website mein bhi login flow integrate karna hota hai. Secret React mein kabhi mat rakho.

Jab Riya **Sign in with Chetqn** click karegi, uska central session valid ho to website ko alag one-time code milega. Agar session expire hai to pehle sign-in aur required verification hogi. Website ka backend code exchange aur token verification ke baad apna session banayega. Notes ke andar Riya ko kya access milega, woh Notes decide karega.
