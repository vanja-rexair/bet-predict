# 🏀⚽ bet-predict

NBA and football match predictions built entirely on free data. No accounts, API keys or paid services.

The app follows every match, gives win probabilities, records what changes before and during the game, and analyses every NBA prediction it gets wrong.

**Live site:** <https://vanja-rexair.github.io/bet-predict/>

> [!IMPORTANT]
> Predictions are probabilities, not betting advice. No model can call every match: even bookmakers' favourites win only about 68% of NBA games.

## Contents

- [Features](#features)
- [Quick start](#quick-start)
- [Commands](#commands)
- [Automatic tracking](#automatic-tracking)
- [Android app](#android-app)
- [How the NBA model works](#how-the-nba-model-works)
- [How the football model works](#how-the-football-model-works)
- [Project structure](#project-structure)
- [Design specification](#design-specification)
- [Limitations](#limitations)

## Features

- **NBA:** win probability, projected score, injuries with sources, live win probability and match events.
- **Football:** 38 leagues and 64 markets, with fair odds, live scores, form, league position and head-to-head results.
- **One final decision per match**, locked at the start and graded as a hit or a miss.
- **Full track record:** matches played, hits, misses, success rate and return, with live results kept apart from simulation.
- **Mistake analysis:** every missed NBA prediction gets an explanation.
- **Betting simulation:** virtual money, your own bookmaker's odds and a history of the last 50 football tickets.
- **Arbitrage:** a stake calculator and live odds from five Serbian bookmakers (MaxBet, Soccerbet, Merkur, BetOle, Admiral), closest matches first.
- **Ticket builder:** combined probability and fair odds for football picks.
- **English and Serbian** interface, with English as the default.
- **Web and Android** from the same codebase.

Bookmaker odds never influence a prediction. They are used only for display, comparison, stake suggestions and paper bets.

## Quick start

Requires [Node.js 24+](https://nodejs.org).

```bash
npm install
npm run bootstrap   # about 45 minutes: downloads history and odds, trains the model, builds the app
npm start
```

Then open <http://localhost:8787>. On Windows you can double-click `start.cmd` instead, which installs and sets everything up on first run.

## Commands

| Command | What it does |
| --- | --- |
| `npm start` | Starts the server and match tracking |
| `npm run bootstrap` | First-time setup: history, odds, training, update and build |
| `npm run update` | Checks NBA matches now |
| `npm run train` | Retrains the NBA model |
| `npm run dev` | Starts the web app in development mode |
| `npm run build` | Builds the web app |
| `npm test` | Runs the engine tests |
| `npm run typecheck` | Type-checks the engine and the web app |
| `npm run apk` | Builds the Android APK (Windows, JDK 21 and Android SDK) |
| `npm run autostart` | Starts the server at Windows sign-in |
| `npm run autostart:remove` | Removes the autostart entry |
| `npm run github` | Sets up tracking on GitHub Actions |

Football commands:

| Command | What it does |
| --- | --- |
| `npm -w engine run cli -- football` | Downloads new data and updates football predictions |
| `npm -w engine run cli -- football-ingest` | Downloads football data only |
| `npm -w engine run cli -- football-tune` | Compares model settings on past seasons |
| `npm -w engine run cli -- all` | Updates both NBA and football |

The bootstrap command sets up the NBA model only. The server updates both sports, so football appears after its first full check.

## Automatic tracking

Matches are tracked by the server, not by the open app. Use one of these as your main option, because each keeps its own track record:

1. **On your computer:** `npm run autostart`. The computer must stay awake while matches are played. Checks run every 2 minutes during NBA games and every 4 to 20 minutes otherwise.
2. **On GitHub Actions:** `npm run github`. Scheduled checks run without your computer and publish the predictions as JSON to a separate public repository.

If the server was off before a match started, the last recorded prediction counts. Matches with no prediction are left out of the live record.

## Android app

1. Run `npm run apk`, then install `dist-apk/nba-predikcije.apk` on your phone.
2. Open the settings and enter the address the server prints at startup, for example `http://192.168.1.10:8787`.
3. Allow notifications. The phone checks for news about every 15 minutes, even when the app is closed.

> [!WARNING]
> The server has no password. Do not expose it to the internet through your router.

## How the NBA model works

| Step | Details |
| --- | --- |
| **Data** | Box scores since 2013/14 (sportsdataverse), schedule, rosters and odds (ESPN), official NBA injury report |
| **Features** | Elo and Glicko, opponent-adjusted ratings, pace, four factors, form, fatigue, travel, injuries, player ratings and RAPM |
| **Models** | Elo, Glicko, logistic regression, gradient-boosted trees and point-margin regression, combined by stacking |
| **Evaluation** | Walk-forward: each month is predicted by a model trained only on earlier matches |
| **Learning** | Ratings change after every match and the model is retrained regularly. Extra corrections are used only while they reduce past error |

## How the football model works

| Step | Details |
| --- | --- |
| **Data** | Results, half-time scores, shots on target, xG where available and average bookmaker odds from [football-data.co.uk](https://www.football-data.co.uk), since 2021/22 |
| **Live scores** | ESPN, refreshed every minute while the app is open |
| **Team strength** | Attack and defence for each team, estimated from the last two years. Recent matches count more |
| **Goals and shots** | The target is half goals and half shots on target, because shots depend less on luck. Leagues without shot data use goals only |
| **Probabilities** | A Dixon-Coles model turns expected goals into a chance for every score, and from there for every market |
| **Evaluation** | Walk-forward: each week is predicted using only matches played before it |

### Leagues

| Region | Leagues |
| --- | --- |
| **England** | Premier League, Championship, League One, League Two, National League |
| **Scotland** | Premiership, Championship, League One, League Two |
| **Germany, Italy, Spain, France** | Top two divisions in each country |
| **Rest of Europe** | Austria, Belgium, Denmark, Finland, Greece, Ireland, Netherlands, Norway, Poland, Portugal, Romania, Russia, Sweden, Switzerland, Turkey |
| **Americas and Asia** | Argentina, Brazil, Mexico, USA, China, Japan |

Sixteen of these leagues have full-time scores only, so half-time markets are not available for them: Argentina, Austria, Brazil, China, Denmark, Finland, Ireland, Japan, Mexico, Norway, Poland, Romania, Russia, Sweden, Switzerland and the USA.

### Markets

- Match result (1X2) and double chance
- Total goals, home goals and away goals
- Both teams to score
- First-half and second-half goals, and a goal in both halves
- Combinations, such as home win and 2+ goals

### Final decision and tickets

The final decision is the most likely market with fair odds of at least 1.30, which means a probability of up to 77%. It locks at kick-off and decides whether the match counts as a hit or a miss.

The ticket builder multiplies the probabilities of the selected matches. Enter your bookmaker's odds to see whether the combined price is better than the fair one.

### Results so far

Simulation from August 2023 to 26 December 2026:

| Measure | Result |
| --- | --- |
| Final decisions | 75.7% correct over 41,437 matches |
| Bets where odds looked better than the model's estimate | −10.8% return over 12,153 bets |
| 1X2 log loss (lower is better) | 1.020 for the model, 0.999 for bookmaker odds |

The bookmakers are still more accurate on 1X2, so value bets are shown for information only. A high hit rate does not mean profit, because safer picks have lower odds.

## Project structure

```text
engine/              Data, models, tracking and local server (TypeScript on Node.js)
  src/football/      Football data, model, markets, simulation and live scores
  src/ml/            Regression, boosting, ratings and metrics
  src/model/         NBA features, ensemble and mistake analysis
  src/pipeline/      Ingest, training, update and JSON export
  src/sources/       Data sources
  test/              Tests
web/                 React app (Vite) and Android wrapper (Capacitor)
scripts/             APK build, autostart and GitHub setup
.github/workflows/   Match tracking and site deployment
```

A more detailed user guide is available in Serbian: [UPUTSTVO.md](UPUTSTVO.md).

## Design specification

The original goals and concepts behind the NBA model. Items that were not built are listed under [Limitations](#limitations).

### Goals

- Use only free software and APIs.
- Predict matches as accurately as the data allows.
- Analyse every wrong prediction and avoid repeating the mistake.
- Show matches played, hits, misses and success rate.

### Algorithms and evaluation

| Concept | Purpose |
| --- | --- |
| **Gradient boosting** (XGBoost, LightGBM, CatBoost) | Main approach for tabular data |
| **Elo / Glicko** | Dynamic team strength, updated after every match |
| **LSTM / RNN** | Optional layer for cyclical form |
| **Regression to the mean** | Expects unusually hot or cold shooting to return to average |
| **Logistic regression** | Turns raw output into a probability |
| **Log loss** | Main measure of probability accuracy |
| **Brier score** | Measures the accuracy and calibration of probabilities |

### Team efficiency

Basketball is modelled per possession, not by average points scored.

| Metric | Meaning |
| --- | --- |
| **Pace** | Possessions per 48 minutes |
| **OffRtg** | Points scored per 100 possessions |
| **DefRtg** | Points allowed per 100 possessions |
| **NetRtg** | OffRtg minus DefRtg |

Dean Oliver's four factors:

1. **Effective field goal percentage (eFG%)** gives extra value to three-pointers: `(FGM + 0.5 × 3PM) / FGA`.
2. **Turnover percentage (TOV%)** is the share of possessions that end in a turnover.
3. **Offensive rebounding percentage (OREB%)** is the share of available offensive rebounds a team collects.
4. **Free throw rate (FT Rate)** compares free throw attempts with field goal attempts.

### Players and line-ups

- **Usage rate (USG%):** share of team possessions a player finishes while on court.
- **PER / BPM:** a player's overall contribution in one number.
- **On/off data:** team performance with and without the player.
- **Replacement value:** effect of giving an absent player's minutes to the bench.

### Fatigue and external factors

- **Tracking data:** distance covered and average speed.
- **Load:** recent minutes of key players, especially those over 30.
- **Schedule:** back-to-backs, 3 games in 4 nights and 4 games in 5 nights.
- **Travel:** distance and time zones crossed in the last 7 days.
- **Home court:** including altitude, for example in Denver.

### Market analysis

- **Implied probability:** `1 / decimal odds`, before removing the bookmaker's margin.
- **Opening and closing lines:** how the odds move before the match.
- **Closing line value (CLV):** whether the odds taken were better than the closing odds. Taking 2.10 when the line closes at 1.85 is positive CLV.
- **Public and sharp money:** share of bets compared with share of money.

## Limitations

### NBA

| Not included | Reason |
| --- | --- |
| Player distance and speed (Second Spectrum) | No free source; recent minutes are used instead |
| Public and sharp money split | No free source; line movement is shown instead |
| LSTM / RNN | Optional in the specification |
| Player age in workload | Not in the free historical data; the whole rotation's minutes are used |

### Football

- Leagues without free data are not covered, for example Serbia and Bosnia and Herzegovina.
- Injuries, line-ups and team news are not part of the model.
- Bookmaker odds are available only for 1X2 and over/under 2.5 goals.
- New or promoted teams have little data, so their matches are marked as less reliable.

### Data sources

Most data sources are unofficial and may change format without notice.
