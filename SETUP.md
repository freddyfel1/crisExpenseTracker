# Running Budget Planner Plus on a new computer

These steps are for Windows (PowerShell). On a Mac they're the same, using the Terminal app instead of PowerShell.

## 1. Install the tools (one time)

- **Node.js**: download the **LTS** version from https://nodejs.org and install it with the default options. Vite needs Node 20.19 or newer.
- **Git**: download from https://git-scm.com and install it with the default options.
- Close and reopen PowerShell, then check both are installed. Each command should print a version number:

  ```bash
  node -v
  git -v
  ```

## 2. Download the project from GitHub

```bash
cd ~/Desktop
git clone https://github.com/freddyfel1/crisExpenseTracker.git budgetplannerplus.finance
```

If the repository is private, Git will open a window asking you to sign in to GitHub. Sign in with your account.

## 3. Install the app's packages

```bash
cd ~/Desktop/budgetplannerplus.finance/web
npm install
```

## 4. Add your Supabase settings

Create a file named exactly **`.env.local`** inside the `web` folder.
In Notepad, use **Save As**, set "Save as type" to **All files**, and type the name with the quotes: `".env.local"`.
Otherwise Notepad saves it as `.env.local.txt` and the app won't find it.

Put these two lines in it, **without** any `< >` brackets:

```
VITE_SUPABASE_URL=https://unjyuxcwqoufpeayapmw.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
```

- For the key, copy the line from `web/.env.local` on a computer where the app already works, or get it from
  Supabase under **Project Settings → API Keys** (the **publishable** key).
- Never use the `secret` or `service_role` key here.
- The URL uses the project's ID (`unjyuxcwqoufpeayapmw`), not its name.
- This file isn't on GitHub, so you have to create it on each new computer.

## 5. Start the app

```bash
npm run dev
```

Open the address on the terminal's **`Local:`** line, usually http://localhost:5173, and sign in with your usual account.
Your data is in Supabase, so it's the same on every computer.

## Every time after that

| To do this | Run |
| --- | --- |
| Start the app | `npm run dev` in the `web` folder |
| Stop the app | Press `Ctrl + C` in the terminal |
| Get the latest changes | `git pull` in the `budgetplannerplus.finance` folder, then `npm install` and `npm run dev` in the `web` folder |

## Troubleshooting

- **"Connect Supabase" screen appears:** `web/.env.local` is missing, misnamed (for example `.env.local.txt`), or has
  wrong values. Fix it, then stop the app with `Ctrl + C` and run `npm run dev` again.
- **"This site can't be reached":** the server isn't running, or it's on a different port. Run `npm run dev` and use
  the address on the `Local:` line.
- **"Port 5173 is in use, trying another one...":** another copy of the app is already running in a different
  terminal window. Close that copy with `Ctrl + C`, or use the new address the terminal shows.
