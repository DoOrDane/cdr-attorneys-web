# CDR Attorneys Inc.

Corporate & commercial law website for **CDR Attorneys Inc.** (Sandton, Bedfordview & Johannesburg), built with **.NET 10 Web API + SQLite** and **Angular**.

## Stack

- **Backend**: ASP.NET Core 10 Web API + Entity Framework Core + SQLite (`backend/`)
- **Frontend**: Angular + `HttpClient` + `ReactiveFormsModule` (`frontend/`)

## Running Locally

### 1. Start the .NET API (port 5050)

```bash
cd backend
dotnet run --urls http://localhost:5050
```

On first startup, `AppDbContext` creates `cdr_attorneys.db` and seeds the practice areas and articles automatically.

### 2. Start the Angular Frontend (port 4200)

```bash
cd frontend
npm install
npx ng serve --proxy-config proxy.conf.json --port 4200
```

Then open `http://localhost:4200` in your browser. All `/api/*` requests are proxied to `http://localhost:5050`.
