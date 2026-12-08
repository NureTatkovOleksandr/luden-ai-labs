# LR3 tests — Windows PowerShell

Run from the repository root. Requirements: Node.js 24, .NET SDK 9.0.317,
local `npm-cli.js` or npm 11, and restored backend packages. API tests spawn
the compiled `LudenWebAPI.dll` and a local fake Firebase REST service.
No real cloud credentials or Stripe account are needed.

```powershell
$env:DOTNET_CLI_HOME="$PWD\.tools\dotnet"
$env:DOTNET_CLI_TELEMETRY_OPTOUT='1'
$env:NUGET_PACKAGES="$PWD\.tools\dotnet\.nuget\packages"
$env:DOTNET_CLI_DO_NOT_USE_MSBUILD_SERVER='1'
dotnet restore Luden-Back-End-main/LudenWebAPI/LudenWebAPI.sln --source $env:NUGET_PACKAGES
dotnet build Luden-Back-End-main/LudenWebAPI/LudenWebAPI.sln --no-restore
node --test tests/lr3/api-t0.test.mjs
node --test tests/lr3/api-t1.test.mjs
node --experimental-strip-types --test tests/lr3/frontend-*.test.mjs
```

The restore source above assumes the workspace cache has packages. If not,
restore from the configured NuGet feed. The API tests require localhost ports.
The fake Firebase database is reset before each case. `setBillStatus` writes
only the fixture state to simulate a completed external payment; it does not
exercise Stripe's live API.

For coverage, install `dotnet-coverage` 18.12.0 and run the same code R0 with
the two frozen test sets:

```powershell
dotnet-coverage collect node --test tests/lr3/api-t0.test.mjs -f cobertura -o reports/lr3/coverage-t0.cobertura.xml
dotnet-coverage collect node --test tests/lr3/api-t1.test.mjs -f cobertura -o reports/lr3/coverage-t1.cobertura.xml
.\reports\lr3\coverage-summary.ps1 reports/lr3/coverage-t0.cobertura.xml
.\reports\lr3\coverage-summary.ps1 reports/lr3/coverage-t1.cobertura.xml
```

To repeat a mutation, copy `Luden-Back-End-main` from tag
`lab03-r0-reconstructed`, apply the relevant `reports/lr3/M*-final.patch`
change to the matching source file, build that copy, then set
`$env:LR3_BACKEND_ROOT` to its absolute path. Run T0 and T1 against the same
copy and unset that environment variable afterward. The patches contain the
one-line behavioral changes and the report records the observed outcome.
