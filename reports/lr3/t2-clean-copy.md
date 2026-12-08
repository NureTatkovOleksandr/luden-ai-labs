# T2 clean-copy reproduction — 2026-12-08

Source commit: `8280c6a85a7085521ae9a033ffb3daddca953654`. Created an ignored local copy with `git clone --local --no-hardlinks . .local/lr3-clean-check`; `git status --short` in that copy was empty before package installation. Commands below ran from the clean-copy root on Windows PowerShell, except frontend commands from `Luden-Front-End-main`.

| Step | Command | Result |
|---|---|---|
| Backend restore | `dotnet restore Luden-Back-End-main/LudenWebAPI.sln -p:RestoreDisableParallel=true` | Exit 0, four projects restored into clean-copy `.local/nuget-packages`. |
| Backend build | `dotnet build Luden-Back-End-main/LudenWebAPI/LudenWebAPI.csproj --no-restore -m:1 -p:UseSharedCompilation=false` | Exit 0, 70 warnings, 0 errors. A repeated `-t:Rebuild` produced the same counts; [full log](t2-clean-rebuild.log). |
| Frontend install | `npm ci --no-audit --no-fund` using npm 11.7.0 | Exit 0, 324 packages added. |
| Frontend build | `npm run build` | Exit 0, TypeScript and Vite built 166 modules. |
| T2 API | `node --test tests/lr3/api-t0.test.mjs tests/lr3/api-t1.test.mjs tests/lr3/api-remediation.test.mjs` | Exit 0, 51/51 passed, 0 failed, 16492.6945 ms. Uses local random-port fake Firebase and real ASP.NET API. |
| Frontend functions | `node --experimental-strip-types --test tests/lr3/frontend-*.test.mjs` | Exit 0, 17/17 passed, 0 failed, 177.4719 ms. |

Environment: Node.js 24.22.3, npm 11.7.0, .NET SDK 9.0.317, Windows PowerShell. For .NET commands: `DOTNET_CLI_HOME=$PWD\.local\dotnet-home`, `NUGET_PACKAGES=$PWD\.local\nuget-packages`, `DOTNET_CLI_TELEMETRY_OPTOUT=1`, `DOTNET_CLI_DO_NOT_USE_MSBUILD_SERVER=1`. npm was invoked via the locally installed `npm-cli.js`; this is equivalent to `npm` on a machine where it is on PATH. The build warnings are baseline code findings, not test failures. No cloud Firebase or live Stripe account was used.
