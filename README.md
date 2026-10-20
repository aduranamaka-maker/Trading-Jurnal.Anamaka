# TradeJournal — Trading Journal & Trade Review Platform

TradeJournal is a modern, high-precision trading journal and performance analytics web application built for systematic and discretionary traders worldwide. It helps forex, index, and commodity traders record executions, track psychological consistency, and review trades with mathematical rigor.

This codebase represents **Stage 1: Complete UI & Prototype Foundation** of a three-stage development roadmap.

---

## Architecture & Technology Stack

- **Framework**: React 19 + TypeScript (ES2022) with Vite
- **Styling**: Tailwind CSS v4 with custom dark/light theme tokens and tabular numerals (`JetBrains Mono` / `Plus Jakarta Sans`)
- **Icons**: Lucide React
- **Data Access Layer**: Dedicated `ITradeRepository` abstraction in `src/services/tradeRepository.ts`
  - Current implementation: `LocalStorageTradeRepository` with realistic seeded data
  - Stage 2 plug-in: `SupabaseTradeRepository` (PostgreSQL + RLS + Storage)
- **Domain Calculations**: Pure, mathematically consistent utilities in `src/utils/calculations.ts` (Net P&L, Win Rate, Profit Factor, Drawdown, Expectancy, Equity curves, Day-of-week, and Distribution buckets)

---

## Project Structure

```
TradeJournal/
├── index.html                   # HTML entry point with metadata & web fonts
├── metadata.json                # AI Studio application metadata
├── package.json                 # Dependencies and build scripts
├── src/
│   ├── main.tsx                 # React DOM bootstrap
│   ├── App.tsx                  # Main application shell, state & routing
│   ├── index.css                # Global Tailwind CSS and scrollbar styling
│   ├── types/
│   │   └── index.ts             # Domain models (Trade, Journal, Events, Reviews, Settings)
│   ├── utils/
│   │   └── calculations.ts      # Pure financial metrics, equity curves & formatters
│   ├── services/
│   │   ├── seedData.ts          # 21+ realistic seeded trades across 3 accounts
│   │   └── tradeRepository.ts   # Repository abstraction layer & local storage adapter
│   ├── components/
│   │   ├── layout/
│   │   │   ├── Sidebar.tsx      # 7-page persistent sidebar navigation
│   │   │   └── Header.tsx       # Top bar, MT5 status, Demo badge, Theme toggle
│   │   ├── charts/
│   │   │   ├── EquityCurveChart.tsx  # Interactive SVG equity & drawdown curve
│   │   │   ├── BarChart.tsx          # SVG bar chart for symbols, strategies, days
│   │   │   └── WinLossDonut.tsx      # SVG donut ring for win/loss ratio
│   │   ├── common/
│   │   │   ├── MetricCard.tsx        # High-density KPI cards
│   │   │   └── ConfirmationModal.tsx # Safe destructive confirmation modal
│   │   ├── trades/
│   │   │   └── TradeFormModal.tsx    # Manual trade creation & editing
│   │   ├── journals/
│   │   │   └── JournalFormModal.tsx  # Multi-account journal management
│   │   └── replay/
│   │       └── ReplayModal.tsx       # Interactive candle replay foundation (M1/M5/M15)
│   └── pages/
│       ├── OverviewPage.tsx     # Page 1: High-level KPI metrics & recent activity
│       ├── JournalsPage.tsx     # Page 2: Multi-account journal overview & CRUD
│       ├── TradesPage.tsx       # Page 3: Searchable, sortable, multi-filtered trade log
│       ├── TradeDetailPage.tsx  # Page 4: Broker execution facts vs trader reflection
│       ├── AnalyticsPage.tsx    # Page 5: In-depth metrics by symbol, strategy, weekday
│       ├── CalendarPage.tsx     # Page 6: Interactive monthly trading calendar
│       ├── ConnectionsPage.tsx  # Page 7: MetaTrader 5 (MT5) connector protocol & guide
│       └── SettingsPage.tsx     # Page 8: Profile, display preferences & JSON/CSV export
```

---

## 8 Primary Pages

1. **Overview Dashboard**: High-level KPIs (Net P&L, Win Rate, Profit Factor, Average Win/Loss, Max Drawdown, Expectancy), interactive cumulative equity and drawdown curve, weekly bar chart, win/loss donut, and recent executions.
2. **Journals**: Group trades by account, broker (Apex, IC Markets, Pepperstone), prop challenge, or trading style. Supports create, edit, inspect, and delete with confirmation.
3. **Trades**: Sortable and filterable table (Symbol, Side, Entry/Exit times, Lots, SL/TP, Net P&L, R-Multiple, Review state, Screenshots). Allows logging and editing manual trades.
4. **Trade Detail & Journal Review**: Clean separation of *Broker-Recorded Facts* (Ticket, Server, Prices, Commission, Swap, Chronological Event Timeline) and *Trader-Written Reflections* (Strategy, Rationale, Market Conditions, Emotional Tags, Rule Adherence, Mistakes, Lessons, Rating).
5. **Detailed Analytics**: Dynamic calculations by symbol, strategy setup, day of week, directional bias (Long vs Short), and P&L distribution.
6. **Trading Calendar**: Interactive monthly calendar with daily P&L color coding and click-to-inspect trade drawer.
7. **Terminal Connections**: Clear MT5 desktop connector status (`Not Connected`), planned MQL5 Expert Advisor integration architecture, WebRequest endpoint guide, and sync telemetry.
8. **Settings & Data**: Trader profile, risk %, theme toggle (Dark/Light), working **Export to CSV**, working **Export to JSON**, seed data restoration, and storage wipe.

---

## Interactive Chart Replay Foundation

Accessible from any trade review or journal detail:
- Configured for **M1, M5, and M15** timeframes
- Step forward, step back, play/pause, restart, and 1x/2x/5x speed controls
- Replay begins at the last closed candle prior to entry to avoid lookahead bias
- Architecture designed to replay historical candles streamed from the user's MT5 terminal without third-party market data subscriptions

---

## Demo Mode Limitations & Development Roadmap

| Stage | Focus | Status |
|---|---|---|
| **Stage 1** | **Frontend Foundation & Prototype UX** (React 19 + TypeScript, 8 Pages, LocalStorage Repository, SVG Analytics, Replay UI) | **Complete** |
| **Stage 2** | **Supabase Cloud Sync & MQL5 EA Connector** (PostgreSQL RLS, Token Auth, Automated Trade Event Ingestion Webhook, Cloud Screenshot Storage, Offline Replay Cache) | Planned |
| **Stage 3** | **Headless Linux VPS Relay & Multi-Terminal Streaming** (Wine MT5 headless worker, live WebSocket streaming, multi-account trade copying sync) | Planned |
