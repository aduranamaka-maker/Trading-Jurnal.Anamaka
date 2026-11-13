//+------------------------------------------------------------------+
//|                                       TradeJournalConnector.mq5  |
//|                   TradeJournal - Professional Trading Analytics  |
//|                         Version 3.52 (UTC Alignment, Complete Replay Bars & Screenshot Format Fix) |
//+------------------------------------------------------------------+
#property copyright "TradeJournal Platform"
#property link      "https://tradejournal.io"
#property version   "3.52"
#property description "Sends trade events, SL/TP changes, close data and chart screenshots to TradeJournal via Supabase."
#property description "Uses per-user Ingest Token. Durable per-account event and screenshot queues."
#property strict

//--- INPUTS
input group "=== 1. Connection Settings (Required) ==="
input string   InpIngestToken     = ""; // Personal token from TradeJournal > Connections
input string   InpAccountLabel    = "My MT5 Account"; // Display name shown in TradeJournal

input group "=== 2. Features ==="
input bool     InpCaptureScreenshots = true;   // Take chart screenshot on Entry and Exit
input bool     InpSyncHistoryBars    = true;   // Send M1/M5/M15 candles for Replay
input int      InpContextBarsBefore  = 100;    // Candles before entry
input int      InpMaxBarsPerBatch    = 300;    // Max bars per request

input group "=== 3. Advanced ==="
input int      InpRetryIntervalSec   = 15;     // Retry interval (seconds)
input int      InpMaxBatchSize       = 15;     // Max events per HTTP request
input bool     InpVerboseLogging     = true;   // Print detailed logs
input int      InpScreenshotWidth    = 1280;   // Screenshot width
input int      InpScreenshotHeight   = 720;    // Screenshot height

//--- CONSTANTS
#define API_ENDPOINT "https://zodviluhritleedbqmmw.supabase.co/functions/v1/mt5-ingest"
#define QUEUE_PREFIX "TradeJournal_EventQueue_"
#define SCREENSHOT_QUEUE_PREFIX "TradeJournal_ScreenshotQueue_"
#define HTTP_TIMEOUT_MS 20000
#define MAX_SCREENSHOT_BYTES (5 * 1024 * 1024)

//--- EVENT STRUCTURE
struct TradeJournalEvent
{
   string   idempotencyKey;
   string   eventType;
   long     positionTicket;
   long     orderTicket;
   long     dealTicket;
   string   symbol;
   string   direction;
   double   volume;
   double   price;
   double   stopLoss;
   double   takeProfit;
   double   profit;
   double   commission;
   double   swap;
   datetime eventTime;
   string   screenshotName;
};

//--- GLOBALS
bool     g_isConfigured   = false;
long     g_accountNumber  = 0;
string   g_brokerServer   = "";
long     g_cachedPositionTickets[];
double   g_cachedSL[];
double   g_cachedTP[];
bool     g_processingQueue = false;
bool     g_processingScreenshots = false;
string   g_queueFilename = "";
string   g_screenshotQueueFilename = "";

//+------------------------------------------------------------------+
//| Expert initialization                                            |
//+------------------------------------------------------------------+
int OnInit()
{
   g_accountNumber = AccountInfoInteger(ACCOUNT_LOGIN);
   g_brokerServer  = AccountInfoString(ACCOUNT_SERVER);

   Print("==========================================================");
   Print("TradeJournalConnector v3.52 starting...");
   g_queueFilename = QUEUE_PREFIX + IntegerToString(g_accountNumber) + ".txt";
   g_screenshotQueueFilename = SCREENSHOT_QUEUE_PREFIX + IntegerToString(g_accountNumber) + ".txt";
   Print("Account: ", g_accountNumber, " | Server: ", g_brokerServer, " | Server UTC offset (sec): ", ComputeServerUtcOffsetSec());

   if(StringLen(InpIngestToken) < 20)
   {
      Print("ERROR: InpIngestToken is missing or too short.");
      Print("Go to TradeJournal -> Connections -> Generate Token and paste it here.");
      g_isConfigured = false;
   }
   else
   {
      g_isConfigured = true;
      Print("Configuration OK. Cloud sync is active. Only the personal connection token is required in EA inputs.");
   }

   Print("Queue file: MQL5\\Files\\", g_queueFilename);
   Print("Screenshot queue: MQL5\\Files\\", g_screenshotQueueFilename);
   Print("If WebRequest is blocked, one-time MT5 allow-list setup is required; see the installation guide.");
   Print("The server endpoint is built into this EA; do not enter a Supabase URL or Supabase API key in EA inputs.");
   Print("==========================================================");

   int retrySeconds = InpRetryIntervalSec;
   if(retrySeconds < 5) retrySeconds = 5;

   if(InpMaxBatchSize < 1 || InpMaxBatchSize > 100)
      Print("WARNING: InpMaxBatchSize is outside recommended range 1..100; runtime will clamp it.");
   if(InpScreenshotWidth < 320 || InpScreenshotHeight < 200)
      Print("WARNING: Screenshot dimensions are unusually small.");

   InitializePositionCache();
   EventSetTimer(retrySeconds);
   ProcessDurableQueue();
   if(IsEventQueueEmpty()) ProcessPendingScreenshots();

   return(INIT_SUCCEEDED);
}

//+------------------------------------------------------------------+
//| Deinitialization                                                 |
//+------------------------------------------------------------------+
void OnDeinit(const int reason)
{
   EventKillTimer();
   Print("TradeJournalConnector stopped. Reason: ", reason);
}

//+------------------------------------------------------------------+
//| Timer - retry queue                                              |
//+------------------------------------------------------------------+
void OnTimer()
{
   if(g_isConfigured)
   {
      ProcessDurableQueue();
      if(IsEventQueueEmpty()) ProcessPendingScreenshots();
   }
}

//+------------------------------------------------------------------+
//| Main trade transaction handler                                   |
//+------------------------------------------------------------------+
void OnTradeTransaction(const MqlTradeTransaction &trans,
                        const MqlTradeRequest &request,
                        const MqlTradeResult &result)
{
   if(trans.type == TRADE_TRANSACTION_DEAL_ADD)
      HandleDealAdd(trans.deal);
   else if(trans.type == TRADE_TRANSACTION_POSITION)
      HandlePositionOrOrderChange(trans);
}

//+------------------------------------------------------------------+
//| Handle new deal (Entry / Partial / Full Close)                   |
//+------------------------------------------------------------------+
void HandleDealAdd(const ulong dealTicket)
{
   if(dealTicket == 0) return;
   if(!HistoryDealSelect(dealTicket)) return;

   long dealEntry = HistoryDealGetInteger(dealTicket, DEAL_ENTRY);
   long dealType  = HistoryDealGetInteger(dealTicket, DEAL_TYPE);
   long posId     = HistoryDealGetInteger(dealTicket, DEAL_POSITION_ID);
   long orderId   = HistoryDealGetInteger(dealTicket, DEAL_ORDER);
   string sym     = HistoryDealGetString(dealTicket, DEAL_SYMBOL);
   double vol     = HistoryDealGetDouble(dealTicket, DEAL_VOLUME);
   double price   = HistoryDealGetDouble(dealTicket, DEAL_PRICE);
   double profit  = HistoryDealGetDouble(dealTicket, DEAL_PROFIT);
   double comm    = HistoryDealGetDouble(dealTicket, DEAL_COMMISSION);
   double swap    = HistoryDealGetDouble(dealTicket, DEAL_SWAP);
   datetime serverTime = (datetime)HistoryDealGetInteger(dealTicket, DEAL_TIME);
   datetime time       = ServerTimeToUtc(serverTime);

   if(dealType != DEAL_TYPE_BUY && dealType != DEAL_TYPE_SELL) return;

   TradeJournalEvent ev;
   ZeroMemory(ev);

   ev.positionTicket = posId;
   ev.orderTicket    = orderId;
   ev.dealTicket     = dealTicket;
   ev.symbol         = sym;
   ev.volume         = vol;
   ev.price          = price;
   ev.profit         = profit;
   ev.commission     = comm;
   ev.swap           = swap;
   ev.eventTime      = time;
   ev.idempotencyKey = StringFormat("deal_%I64d_%I64d_%I64d", g_accountNumber, (long)dealTicket, (long)time);

   bool isExit = (dealEntry == DEAL_ENTRY_OUT || dealEntry == DEAL_ENTRY_OUT_BY);

   if(dealType == DEAL_TYPE_BUY)
      ev.direction = isExit ? "SHORT" : "LONG";
   else
      ev.direction = isExit ? "LONG" : "SHORT";

   if(PositionSelectByTicket(posId))
   {
      ev.stopLoss   = PositionGetDouble(POSITION_SL);
      ev.takeProfit = PositionGetDouble(POSITION_TP);
   }

   if(dealEntry == DEAL_ENTRY_IN)
   {
      ev.eventType = "POSITION_FILLED";

      if(InpSyncHistoryBars)
         SyncTradeHistoricalCandles(sym, serverTime, posId);

      if(InpVerboseLogging)
         Print("ENTRY recorded | Pos #", posId, " | ", sym, " | Vol: ", vol, " | Price: ", price);
   }
   else if(dealEntry == DEAL_ENTRY_OUT ||
           dealEntry == DEAL_ENTRY_OUT_BY ||
           dealEntry == DEAL_ENTRY_INOUT)
   {
      bool stillOpen = PositionSelectByTicket(posId) &&
                       PositionGetDouble(POSITION_VOLUME) > 0.0000001;

      if(stillOpen)
      {
         ev.eventType = "PARTIAL_CLOSE";

         if(InpVerboseLogging)
            Print("PARTIAL CLOSE | Pos #", posId, " | Profit: ", profit);
      }
      else
      {
         ev.eventType = "POSITION_CLOSED";

         if(InpSyncHistoryBars)
            SyncTradeHistoricalCandles(sym, serverTime, posId);

         if(InpVerboseLogging)
            Print("FULL CLOSE | Pos #", posId, " | Profit: ", profit);
      }
   }
   else return;

   // Capture locally now, but do not enqueue the upload task until the trade event
   // has been durably written. Upload processing waits until the event queue drains.
   string screenshotTag = "";
   string screenshotFile = "";
   if(InpCaptureScreenshots && ev.eventType == "POSITION_FILLED") screenshotTag = "ENTRY";
   if(InpCaptureScreenshots && ev.eventType == "POSITION_CLOSED") screenshotTag = "EXIT";
   if(screenshotTag != "") screenshotFile = CaptureChartScreenshotToFile(screenshotTag, posId, sym);

   if(!AppendEventToQueue(ev))
   {
      Print("CRITICAL: trade event could not be persisted; screenshot upload was not queued.");
      return;
   }
   ProcessDurableQueue();
   if(screenshotFile != "") QueueScreenshotTask(screenshotTag, posId, sym, screenshotFile);
   if(IsEventQueueEmpty()) ProcessPendingScreenshots();
}

// Seed the SL/TP cache for positions already open at EA startup.
void InitializePositionCache()
{
   int total = PositionsTotal();

   for(int i = 0; i < total; i++)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;

      int n = ArraySize(g_cachedPositionTickets);

      ArrayResize(g_cachedPositionTickets, n + 1);
      ArrayResize(g_cachedSL, n + 1);
      ArrayResize(g_cachedTP, n + 1);

      g_cachedPositionTickets[n] = (long)ticket;
      g_cachedSL[n] = PositionGetDouble(POSITION_SL);
      g_cachedTP[n] = PositionGetDouble(POSITION_TP);
   }
}

//+------------------------------------------------------------------+
//| Handle SL / TP modification                                      |
//+------------------------------------------------------------------+
void HandlePositionOrOrderChange(const MqlTradeTransaction &trans)
{
   long posId = (long)trans.position;
   if(posId <= 0 || !PositionSelectByTicket((ulong)posId)) return;

   double sl = PositionGetDouble(POSITION_SL);
   double tp = PositionGetDouble(POSITION_TP);
   string sym = PositionGetString(POSITION_SYMBOL);
   int digits = (int)SymbolInfoInteger(sym, SYMBOL_DIGITS);

   int idx = -1;

   for(int i = 0; i < ArraySize(g_cachedPositionTickets); i++)
   {
      if(g_cachedPositionTickets[i] == posId)
      {
         idx = i;
         break;
      }
   }

   if(idx < 0)
   {
      int n = ArraySize(g_cachedPositionTickets);

      ArrayResize(g_cachedPositionTickets, n + 1);
      ArrayResize(g_cachedSL, n + 1);
      ArrayResize(g_cachedTP, n + 1);

      g_cachedPositionTickets[n] = posId;
      g_cachedSL[n] = sl;
      g_cachedTP[n] = tp;
      return;
   }

   bool slChanged = (MathAbs(g_cachedSL[idx] - sl) > MathPow(10.0, -digits) / 2.0);
   bool tpChanged = (MathAbs(g_cachedTP[idx] - tp) > MathPow(10.0, -digits) / 2.0);

   if(!slChanged && !tpChanged) return;

   // Update cache first so duplicate transaction notifications do not enqueue duplicates.
   g_cachedSL[idx] = sl;
   g_cachedTP[idx] = tp;

   double volume = PositionGetDouble(POSITION_VOLUME);
   double openPrice = PositionGetDouble(POSITION_PRICE_OPEN);
   string direction = (PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY) ? "LONG" : "SHORT";
   datetime eventTime = ServerTimeToUtc(TimeCurrent());
   long tick = (long)GetTickCount();
   double point = MathMax(SymbolInfoDouble(sym, SYMBOL_POINT), 0.00000001);

   if(slChanged)
   {
      TradeJournalEvent slEv;
      ZeroMemory(slEv);
      slEv.eventType = "SL_MODIFIED";
      slEv.positionTicket = posId;
      slEv.symbol = sym;
      slEv.direction = direction;
      slEv.volume = volume;
      slEv.price = openPrice; // Endpoint requires a finite price for every event.
      slEv.stopLoss = sl;
      slEv.takeProfit = tp;
      slEv.eventTime = eventTime;
      slEv.idempotencyKey = StringFormat("sltp_sl_%I64d_%I64d_%I64d_%I64d_%I64d",
         g_accountNumber, posId, (long)eventTime, tick, (long)MathRound(sl / point));
      if(AppendEventToQueue(slEv) && InpVerboseLogging)
         Print("SL_MODIFIED | Pos #", posId, " | SL: ", sl, " | TP: ", tp);
   }

   if(tpChanged)
   {
      TradeJournalEvent tpEv;
      ZeroMemory(tpEv);
      tpEv.eventType = "TP_MODIFIED";
      tpEv.positionTicket = posId;
      tpEv.symbol = sym;
      tpEv.direction = direction;
      tpEv.volume = volume;
      tpEv.price = openPrice; // Endpoint requires a finite price for every event.
      tpEv.stopLoss = sl;
      tpEv.takeProfit = tp;
      tpEv.eventTime = eventTime;
      tpEv.idempotencyKey = StringFormat("sltp_tp_%I64d_%I64d_%I64d_%I64d_%I64d",
         g_accountNumber, posId, (long)eventTime, tick, (long)MathRound(tp / point));
      if(AppendEventToQueue(tpEv) && InpVerboseLogging)
         Print("TP_MODIFIED | Pos #", posId, " | SL: ", sl, " | TP: ", tp);
   }
   ProcessDurableQueue();
}

//+------------------------------------------------------------------+
//| Capture chart screenshot and upload                              |
//+------------------------------------------------------------------+
string CaptureChartScreenshotToFile(string tag, long positionId, string symbol)
{
   string safeSymbol = symbol;
   StringReplace(safeSymbol, "/", "_");
   StringReplace(safeSymbol, "\\", "_");
   StringReplace(safeSymbol, "|", "_");

   string filename = StringFormat("TJ_%I64d_%s_%s_%I64d_%I64d_%I64d.png",
                                  g_accountNumber, safeSymbol, tag, positionId,
                                  (long)ServerTimeToUtc(TimeCurrent()), (long)GetTickCount());
   if(!ChartScreenShot(0, filename, InpScreenshotWidth, InpScreenshotHeight, ALIGN_RIGHT))
   {
      if(InpVerboseLogging) Print("Screenshot failed for ", filename, "; error=", GetLastError());
      return "";
   }
   if(InpVerboseLogging) Print("Screenshot queued locally: ", filename);
   return filename;
}

void QueueScreenshotTask(string tag, long positionId, string symbol, string filename)
{
   // Fields are sanitized to avoid the pipe delimiter corrupting the queue format.
   StringReplace(symbol, "|", "_");
   StringReplace(filename, "|", "_");
   int h = FileOpen(g_screenshotQueueFilename, FILE_READ|FILE_WRITE|FILE_TXT|FILE_ANSI);
   if(h == INVALID_HANDLE)
   {
      Print("ERROR: Could not open screenshot queue; screenshot task not recorded. Error: ", GetLastError());
      return;
   }
   FileSeek(h, 0, SEEK_END);
   FileWriteString(h, tag + "|" + IntegerToString(positionId) + "|" + symbol + "|" + filename + "\n");
   FileClose(h);
}

bool IsEventQueueEmpty()
{
   int h = FileOpen(g_queueFilename, FILE_READ|FILE_TXT|FILE_ANSI);
   if(h == INVALID_HANDLE) return true;
   bool empty = FileIsEnding(h);
   if(!empty)
   {
      string first = FileReadString(h);
      empty = (StringLen(first) == 0 && FileIsEnding(h));
   }
   FileClose(h);
   return empty;
}

void ProcessPendingScreenshots()
{
   if(!g_isConfigured || g_processingScreenshots || !IsEventQueueEmpty()) return;
   g_processingScreenshots = true;

   int h = FileOpen(g_screenshotQueueFilename, FILE_READ|FILE_TXT|FILE_ANSI);
   if(h == INVALID_HANDLE) { g_processingScreenshots = false; return; }
   string lines[];
   while(!FileIsEnding(h))
   {
      string line = FileReadString(h);
      if(StringLen(line) > 5)
      {
         int n = ArraySize(lines); ArrayResize(lines, n+1); lines[n] = line;
      }
   }
   FileClose(h);
   if(ArraySize(lines) == 0) { g_processingScreenshots = false; return; }

   string remaining[];
   bool failedSeen = false;
   for(int i=0; i<ArraySize(lines); i++)
   {
      string f[]; int n = StringSplit(lines[i], '|', f);
      if(n < 4) { Print("Malformed screenshot queue row retained."); int k=ArraySize(remaining); ArrayResize(remaining,k+1); remaining[k]=lines[i]; failedSeen=true; continue; }
      // Once one upload fails, retain it and later tasks in order to avoid repeated reordering.
      if(failedSeen) { int k=ArraySize(remaining); ArrayResize(remaining,k+1); remaining[k]=lines[i]; continue; }
      if(!UploadScreenshotFile(f[3], f[0], (long)StringToInteger(f[1]), f[2]))
      {
         int k=ArraySize(remaining); ArrayResize(remaining,k+1); remaining[k]=lines[i]; failedSeen=true;
      }
      else if(InpVerboseLogging) Print("Screenshot uploaded: ", f[3]);
   }

   if(ArraySize(remaining) == 0) FileDelete(g_screenshotQueueFilename);
   else
   {
      int wh = FileOpen(g_screenshotQueueFilename, FILE_WRITE|FILE_TXT|FILE_ANSI);
      if(wh != INVALID_HANDLE)
      {
         for(int j=0; j<ArraySize(remaining); j++) FileWriteString(wh, remaining[j] + "\n");
         FileClose(wh);
      }
      else Print("ERROR: Could not rewrite screenshot queue; original queue may require recovery.");
   }
   g_processingScreenshots = false;
}

//+------------------------------------------------------------------+
//| Upload screenshot as base64                                      |
//+------------------------------------------------------------------+
bool UploadScreenshotFile(string filename, string tag, long positionId, string symbol)
{
   if(!g_isConfigured) return false;

   int h = FileOpen(filename, FILE_READ|FILE_BIN);
   if(h == INVALID_HANDLE) return false;

   ulong size = FileSize(h);

   if(size == 0 || size > MAX_SCREENSHOT_BYTES)
   {
      FileClose(h);
      Print("Screenshot exceeds configured upload limit: ", size);
      return false;
   }

   uchar bytes[];
   ArrayResize(bytes, (int)size);
   FileReadArray(h, bytes, 0, (int)size);
   FileClose(h);

   string base64 = Base64Encode(bytes);
   if(StringLen(base64) < 10) return false;

   string json = "{";
   json += "\"action\":\"screenshot_upload\",";
   json += "\"account_number\":\"" + IntegerToString(g_accountNumber) + "\",";
   json += "\"position_ticket\":\"" + IntegerToString(positionId) + "\",";
   json += "\"symbol\":\"" + JsonEscape(symbol) + "\",";
   json += "\"screenshot_type\":\"" + tag + "\",";
   json += "\"filename\":\"" + JsonEscape(filename) + "\",";
   json += "\"image_base64\":\"" + base64 + "\",";
   json += "\"timestamp\":" + IntegerToString((long)ServerTimeToUtc(TimeCurrent()));
   json += "}";

   return SendHttpRequest(json);
}

//+------------------------------------------------------------------+
//| Sync historical candles for Replay                               |
//+------------------------------------------------------------------+
void SyncTradeHistoricalCandles(string symbol, datetime tradeTime, long positionId)
{
   if(!g_isConfigured || !InpSyncHistoryBars) return;

   ENUM_TIMEFRAMES tfs[3] = {PERIOD_M1, PERIOD_M5, PERIOD_M15};
   string labels[3] = {"M1", "M5", "M15"};

   int barsToCopy = InpMaxBarsPerBatch;
   if(barsToCopy < 1) barsToCopy = 1;
   if(barsToCopy > 1000) barsToCopy = 1000;

   for(int t = 0; t < 3; t++)
   {
      int seconds = PeriodSeconds(tfs[t]);
      datetime fromTime = tradeTime - (datetime)(MathMax(0, InpContextBarsBefore) * seconds);

      MqlRates rates[];
      ArraySetAsSeries(rates, false);

      int copied = CopyRates(symbol, tfs[t], fromTime, tradeTime + seconds * 2, rates);

      if(copied <= 0)
      {
         if(InpVerboseLogging)
            Print("CopyRates failed for ", symbol, " ", labels[t], ". Error: ", GetLastError());
         continue;
      }

      if(copied > barsToCopy)
      {
         int start = copied - barsToCopy;
         MqlRates trimmed[];
         ArrayResize(trimmed, barsToCopy);

         for(int j = 0; j < barsToCopy; j++)
            trimmed[j] = rates[start + j];

         ArrayCopy(rates, trimmed);
         ArrayResize(rates, barsToCopy);
         copied = barsToCopy;
      }

      int digits = (int)SymbolInfoInteger(symbol, SYMBOL_DIGITS);

      string json = "{";
      json += "\"action\":\"candle_batch\",";
      json += "\"account_number\":\"" + IntegerToString(g_accountNumber) + "\",";
      json += "\"position_ticket\":\"" + IntegerToString(positionId) + "\",";
      json += "\"symbol\":\"" + JsonEscape(symbol) + "\",";
      json += "\"timeframe\":\"" + labels[t] + "\",";
      json += "\"bar_count\":" + IntegerToString(copied) + ",";
      json += "\"bars\":[";

      for(int i = 0; i < copied; i++)
      {
         if(i > 0) json += ",";

         json += "{";
         json += "\"time\":" + IntegerToString((long)ServerTimeToUtc(rates[i].time)) + ",";
         json += "\"open\":" + DoubleToString(rates[i].open, digits) + ",";
         json += "\"high\":" + DoubleToString(rates[i].high, digits) + ",";
         json += "\"low\":" + DoubleToString(rates[i].low, digits) + ",";
         json += "\"close\":" + DoubleToString(rates[i].close, digits) + ",";
         json += "\"volume\":" + IntegerToString((long)rates[i].tick_volume);
         json += "}";
      }

      json += "]}";

      if(!SendHttpRequest(json) && InpVerboseLogging)
         Print("Candle batch upload failed: ", symbol, " ", labels[t]);
   }
}

//+------------------------------------------------------------------+
//| Append event to durable local queue                              |
//+------------------------------------------------------------------+
bool AppendEventToQueue(const TradeJournalEvent &ev)
{
   string line = StringFormat(
      "%s|%s|%I64d|%I64d|%I64d|%s|%s|%.4f|%.5f|%.5f|%.5f|%.2f|%.2f|%.2f|%d|%s",
      ev.idempotencyKey, ev.eventType,
      ev.positionTicket, ev.orderTicket, ev.dealTicket,
      ev.symbol, ev.direction,
      ev.volume, ev.price, ev.stopLoss, ev.takeProfit,
      ev.profit, ev.commission, ev.swap,
      (long)ev.eventTime, ev.screenshotName
   );

   int h = FileOpen(g_queueFilename, FILE_READ|FILE_WRITE|FILE_TXT|FILE_ANSI);
   if(h == INVALID_HANDLE)
   {
      Print("CRITICAL: Cannot open event queue; event was not persisted. Error: ", GetLastError());
      return false;
   }

   FileSeek(h, 0, SEEK_END);
   uint written = FileWriteString(h, line + "\n");
   FileFlush(h);
   FileClose(h);
   if(written == 0)
   {
      Print("CRITICAL: Failed writing event queue row; event may not be persisted.");
      return false;
   }
   return true;
}

//+------------------------------------------------------------------+
//| Process and send queued events                                   |
//+------------------------------------------------------------------+
void ProcessDurableQueue()
{
   if(!g_isConfigured || g_processingQueue) return;

   g_processingQueue = true;

   int h = FileOpen(g_queueFilename, FILE_READ|FILE_TXT|FILE_ANSI);

   if(h == INVALID_HANDLE)
   {
      g_processingQueue = false;
      return;
   }

   string allLines[];

   while(!FileIsEnding(h))
   {
      string line = FileReadString(h);

      if(StringLen(line) > 10)
      {
         int n = ArraySize(allLines);
         ArrayResize(allLines, n + 1);
         allLines[n] = line;
      }
   }

   FileClose(h);

   int total = ArraySize(allLines);

   if(total == 0)
   {
      g_processingQueue = false;
      return;
   }

   int batchLimit = InpMaxBatchSize;
   if(batchLimit < 1) batchLimit = 1;
   if(batchLimit > 100) batchLimit = 100;

   int count = MathMin(total, batchLimit);

   string batch[];
   ArrayResize(batch, count);

   for(int i = 0; i < count; i++)
      batch[i] = allLines[i];

   string json = BuildBatchJson(batch, count);

   if(StringLen(json) < 2)
   {
      Print("ERROR: Queue batch could not be built. No queued events were removed.");
      g_processingQueue = false;
      return;
   }

   bool ok = SendHttpRequest(json);

   if(ok)
   {
      if(total > count)
      {
         int h2 = FileOpen(g_queueFilename, FILE_WRITE|FILE_TXT|FILE_ANSI);

         if(h2 != INVALID_HANDLE)
         {
            for(int j = count; j < total; j++)
               FileWriteString(h2, allLines[j] + "\n");

            FileClose(h2);
         }
         else
         {
            Print("WARNING: batch sent, but could not rewrite remaining queue. Do not delete queue file manually.");
         }
      }
      else
      {
         FileDelete(g_queueFilename);
      }

      if(InpVerboseLogging)
         Print("Successfully sent ", count, " events; queue had ", total, ".");
   }

   g_processingQueue = false;
}

//+------------------------------------------------------------------+
//| Build JSON for event_batch                                       |
//+------------------------------------------------------------------+
string BuildBatchJson(const string &lines[], int count)
{
   string json = "{";
   json += "\"action\":\"event_batch\",";
   json += "\"account_label\":\"" + JsonEscape(InpAccountLabel) + "\",";
   json += "\"account_number\":\"" + IntegerToString(g_accountNumber) + "\",";
   json += "\"broker_server\":\"" + JsonEscape(g_brokerServer) + "\",";
   json += "\"terminal_build\":" + IntegerToString(TerminalInfoInteger(TERMINAL_BUILD)) + ",";
   json += "\"events\":[";

   int added = 0;

   for(int i = 0; i < count; i++)
   {
      string f[];
      int n = StringSplit(lines[i], '|', f);

      if(n < 15)
      {
         Print("ERROR: Malformed queue row #", i, ". Queue retained to prevent event loss.");
         return "";
      }

      if(added > 0) json += ",";

      json += "{";
      json += "\"idempotency_key\":\"" + JsonEscape(f[0]) + "\",";
      json += "\"event_type\":\"" + JsonEscape(f[1]) + "\",";
      json += "\"position_ticket\":\"" + JsonEscape(f[2]) + "\",";
      json += "\"order_ticket\":\"" + JsonEscape(f[3]) + "\",";
      json += "\"deal_ticket\":\"" + JsonEscape(f[4]) + "\",";
      json += "\"symbol\":\"" + JsonEscape(f[5]) + "\",";
      json += "\"direction\":\"" + JsonEscape(f[6]) + "\",";
      json += "\"volume\":" + f[7] + ",";
      json += "\"price\":" + f[8] + ",";
      json += "\"stop_loss\":" + f[9] + ",";
      json += "\"take_profit\":" + f[10] + ",";
      json += "\"profit\":" + f[11] + ",";
      json += "\"commission\":" + f[12] + ",";
      json += "\"swap\":" + f[13] + ",";
      json += "\"timestamp\":" + f[14];

      if(n > 15 && StringLen(f[15]) > 0)
         json += ",\"screenshot_name\":\"" + JsonEscape(f[15]) + "\"";

      json += "}";
      added++;
   }

   if(added == 0) return "";

   json += "]}";
   return json;
}

//+------------------------------------------------------------------+
//| Send HTTP POST request                                           |
//+------------------------------------------------------------------+
bool SendHttpRequest(string jsonBody)
{
   if(!g_isConfigured) return false;
   if(StringLen(jsonBody) < 2) return false;

   char postData[];
   char resultData[];
   string resultHeaders;

   string headers =
      "Content-Type: application/json; charset=utf-8\r\n"
      "Authorization: Bearer " + InpIngestToken + "\r\n";

   int converted = StringToCharArray(jsonBody, postData, 0, WHOLE_ARRAY, CP_UTF8);

   if(converted <= 1) return false;

   ArrayResize(postData, converted - 1);

   ResetLastError();

   int res = WebRequest(
      "POST",
      API_ENDPOINT,
      headers,
      HTTP_TIMEOUT_MS,
      postData,
      resultData,
      resultHeaders
   );

   if(res == -1)
   {
      int err = GetLastError();

      if(err == 4060)
         Print("CRITICAL: WebRequest is blocked by MT5. Add the TradeJournal server origin to the MT5 Expert Advisors allow-list, then restart the EA.");
      else
         Print("WebRequest failed. Error: ", err);

      return false;
   }

   string responseText = CharArrayToString(resultData, 0, ArraySize(resultData), CP_UTF8);

   if(res >= 200 && res < 300)
   {
      if(StringFind(responseText, "\"success\":true") >= 0 ||
         StringFind(responseText, "\"success\": true") >= 0)
         return true;

      Print("Server returned HTTP ", res, " but did not confirm success. Queue retained.");
      return false;
   }

   if(StringLen(responseText) > 400)
      responseText = StringSubstr(responseText, 0, 400);

   Print("Server returned HTTP ", res, ". Response preview: ", responseText);

   return false;
}

//+------------------------------------------------------------------+
//| Simple Base64 encoder                                            |
//+------------------------------------------------------------------+
string Base64Encode(const uchar &data[])
{
   const string alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
   string out = "";
   int len = ArraySize(data);

   for(int i = 0; i < len; i += 3)
   {
      int b1 = (int)data[i];

      bool hasB2 = (i + 1 < len);
      bool hasB3 = (i + 2 < len);

      int b2 = hasB2 ? (int)data[i + 1] : 0;
      int b3 = hasB3 ? (int)data[i + 2] : 0;

      int e1 = (b1 >> 2) & 63;
      int e2 = ((b1 & 3) << 4) | ((b2 >> 4) & 15);
      int e3 = ((b2 & 15) << 2) | ((b3 >> 6) & 3);
      int e4 = b3 & 63;

      out += StringSubstr(alphabet, e1, 1);
      out += StringSubstr(alphabet, e2, 1);
      out += hasB2 ? StringSubstr(alphabet, e3, 1) : "=";
      out += hasB3 ? StringSubstr(alphabet, e4, 1) : "=";
   }

   return out;
}

// Escape strings before embedding them in JSON.
string JsonEscape(string value)
{
   StringReplace(value, "\\", "\\\\");
   StringReplace(value, "\"", "\\\"");
   StringReplace(value, "\r", "\\r");
   StringReplace(value, "\n", "\\n");
   StringReplace(value, "\t", "\\t");

   return value;
}

//+------------------------------------------------------------------+
//| Broker server time -> UTC conversion helpers                     |
//+------------------------------------------------------------------+
int ComputeServerUtcOffsetSec()
{
   long diff = (long)TimeTradeServer() - (long)TimeGMT();
   // Round to nearest 15 minutes (900 sec) to absorb millisecond boundary drift
   return (int)(MathRound((double)diff / 900.0) * 900);
}

datetime ServerTimeToUtc(datetime serverTime)
{
   if(serverTime <= 0) return serverTime;
   return (datetime)((long)serverTime - ComputeServerUtcOffsetSec());
}

