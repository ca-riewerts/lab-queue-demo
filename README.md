# LabQ on SQLite

The lab question queue with no Epic packages. Data is in a SQLite file; live updates use SignalR.
Users sign in with Windows (Negotiate). A user is only their Windows name: the app shows the
username (the part after the backslash) and stores nothing else about people.

## Setup

1. Install the .NET 10 SDK and Node 22.
2. Copy `trainers.example.json` to `trainers.json` and put your own `DOMAIN\user` in it.
   The real file is git-ignored; the app will not start without it.
3. Install the client packages once: `npm install` in `ClientApp`.

## Build, test, run

From the repo root:

- Build: `dotnet build LabQueue.sln`
- Test: `dotnet test LabQueue.sln`

Run the server, from the repo root:

- `dotnet run` uses the `http` profile: http://localhost:5245
- `dotnet run --launch-profile https`: https://localhost:7168 (and http 5245), opens Swagger

Run the client, from `ClientApp`: `npm start`. It serves on
http://localhost:3000 and passes `/api` and `/queueHub` to the server on port 5245.

`dotnet run` alone does not serve the React app in development: nothing copies
`ClientApp\dist` into `wwwroot` until publish. Use `npm start` and port 3000.

Windows sign-in works under Kestrel through Negotiate; no IIS is needed to run it locally.

The `LabQueue.code-workspace` file has VS Code tasks for all of the above.

## Layout

- `LabQueue.sln`
- `LabQueue.csproj` the web app, in the repo root: `Controllers`, `Hubs`, `Data`, `Models`,
  `ClientApp` (React)
- `tests\LabQueue.Tests\` the xunit tests
- `nuget.config`, `Directory.Build.props` apply to both projects
- `.github\workflows\ci.yml` builds the client and runs the tests

## Trainers

`trainers.json` lists the trainers by Windows name:

```json
{ "Trainers": ["DOMAIN\\user"] }
```

Add or remove a name and save. The app reads the file again on its own, no restart. Case does not
matter. Everyone not listed is a trainee. The build copies the file next to the app (`bin\...`,
and the publish folder); when running from a published folder, edit the copy there.

## Database

`App_Data\labq.db` in the repo root, created on first start. Delete it (with any
`labq.db-wal` and `labq.db-shm`) to start empty. The app creates tables when the file is missing
but never changes an existing file's tables, so delete it after a schema change. The path is
`ConnectionStrings:LabQ` in `appsettings.json`. `App_Data` and `*.db` are git-ignored.

## Packages

`nuget.config` clears all sources and uses only nuget.org. Packages restore into `.nuget-packages`
(set in `Directory.Build.props`, git-ignored), so nothing comes from a shared cache. npm uses
whatever registry your machine is set to.

## Tests

The tests cover the queue rules, two trainers taking one question at once, and the trainer list.
They use their own trainer file and write temporary databases under the test output folder.

## IIS

`dotnet publish LabQueue.csproj -c Release` runs `npm install` and `npm run build` in
`ClientApp` and puts the React build in the publish folder's `wwwroot`. The client build expects to
be served under `/LabQ/`, so host it as the `LabQ` application. Turn on Windows Authentication for
the site, and give the app pool write access to `App_Data`. `trainers.json` is in the publish
folder.
