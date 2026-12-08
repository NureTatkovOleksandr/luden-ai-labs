# LR3: відтворення перевірок Luden (Windows PowerShell)

Потрібні Node.js 24, npm 11, .NET SDK 9. Команди виконуються з кореня репозиторію. Тести піднімають справжній ASP.NET API та локальну фальшиву Firebase REST базу на випадкових портах; Stripe та хмарні ключі не потрібні.

```powershell
$env:DOTNET_CLI_HOME = "$PWD\.local\dotnet-home"
$env:NUGET_PACKAGES = "$PWD\.local\nuget-packages"
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$env:DOTNET_CLI_DO_NOT_USE_MSBUILD_SERVER = '1'
dotnet restore Luden-Back-End-main/LudenWebAPI.sln
dotnet build Luden-Back-End-main/LudenWebAPI/LudenWebAPI.csproj --no-restore -m:1 -p:UseSharedCompilation=false
Push-Location Luden-Front-End-main
npm ci
npm run build
npm run lint
Pop-Location
```

Збірка створює `Luden-Back-End-main/LudenWebAPI/bin/Debug/net9.0/LudenWebAPI.dll`, який запускає `tests/lr3/harness.mjs`. `-m:1` усуває нестійкий збій паралельної збірки на перевіреному Windows стенді. На T3 `npm run lint` проходить з кодом 0; повний backend rebuild має 70 попереджень без помилок.

## Набори

```powershell
# T0 на поточному коді:
node --test tests/lr3/api-t0.test.mjs
# T2 API включає всі твердження T0, T1, пізніший кейс Антона та нові перевірки:
node --test tests/lr3/api-t0.test.mjs tests/lr3/api-t1.test.mjs tests/lr3/api-remediation.test.mjs
# Frontend функції:
node --experimental-strip-types --test tests/lr3/frontend-*.test.mjs

# T3 шлях Stripe через локальний provider stub (лише Development):
$env:LR3_PAYMENT_MODE = 'StripeStub'
node --test tests/lr3/api-stripe-stub.test.mjs
Remove-Item Env:LR3_PAYMENT_MODE
```

`api-t0.test.mjs` не змінювався; оракули 401 для профілю та порожньої бібліотеки нового користувача включені повністю. Кейс Антона для UAH → 400 не входить до історичної матриці на `deb962a`.

T3 зафіксовано на `f8d8b23`: основний API 52/52, Stripe stub 7/7, frontend 19/19. Stub не списує коштів і не замінює зовнішній Stripe Test Mode. На обмеженому Codex sandbox інтеграційні процеси потребують доступу до loopback; без нього API може слухати порт, але harness не отримає відповіді.

## Покриття

Встановити `dotnet-coverage` 18.12.0. Обидва набори запускати на одному коді й з однаковою тестовою ізоляцією:

```powershell
dotnet-coverage collect node --test tests/lr3/api-t0.test.mjs -f cobertura -o reports/lr3/t2-on-final-code-t0.cobertura.xml
dotnet-coverage collect node --test tests/lr3/api-t0.test.mjs tests/lr3/api-t1.test.mjs tests/lr3/api-remediation.test.mjs -f cobertura -o reports/lr3/t2-api.cobertura.xml
.\reports\lr3\coverage-summary.ps1 reports/lr3/t2-on-final-code-t0.cobertura.xml
.\reports\lr3\coverage-summary.ps1 reports/lr3/t2-api.cobertura.xml
```

## Браузерний стенд

Після збірки API і `npm ci` запустити `node tools/lr3-manual-stack.mjs` з кореня та відкрити `http://127.0.0.1:5174/Luden-Front-End/`. Seed має чотири товари з жанрами Adventure/Puzzle; API працює на :5195, тестова база на :5196. Demo режим доступний лише в Development і не робить реальних платежів.

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:5196/__control -ContentType application/json -Body '{"failProductsOnce":true}'
```

Після команди відновити сторінку, перевірити помилку та кнопку `Try again`, натиснути її й перевірити появу товарів. Для стану завантаження встановити `productsDelayMs` (наприклад 1500) через той самий endpoint і відновити сторінку. Нові та історичні протоколи лежать окремо у `reports/lr3/`.

Для M1–M3 використати код R0 (`lab03-r0-reconstructed`), архівні патчі `reports/lr3/M*-final.patch` і відповідні логи. Це окремий зріз від T2.
