//+------------------------------------------------------------------+
//|                                       TradeJournalConnector.mq5  |
//|                   TradeJournal - Professional Trading Analytics  |
//|                            https://tradejournal.io               |
//+------------------------------------------------------------------+
#property copyright "TradeJournal Platform"
#property link      "https://tradejournal.io"
#property version   "3.00"
#property description "Automated trade event streamer, historical candle synchronizer, and chart screenshot publisher for MT5."
#property description "Durable offline event queue, idempotent transaction delivery, zero password transmission, and native CopyRates candle export."

//--- INPUT PARAMETERS
input group "=== Cloud Ingestion Endpoint ==="
input string   InpApiEndpoint       = "https://zodviluhritleedbqmmw.supabase.co/functions/v1/mt5-ingest"; // WebRequest Allowed Ingest URL
input string   InpIngestToken       = ""; // Secret Ingest Token (tj_live_ea_...) - Keep Private!
input string   InpAccountLabel      = "MT5 Live Account"; // Human-readable Account Label

input group "=== Historical Replay Candle Settings ==="
input bool     InpSyncHistoryBars   = true;  // Sync M1, M5, M15 historical candles for Replay
input int      InpContextBarsBefore = 100;   // Number of historical bars before trade entry
input int      InpMaxBarsPerBatch   = 300;   // Maximum bars per candle batch upload

input group "=== Chart Screenshot Settings ==="
input bool     InpCaptureScreenshots = true;  // Capture Chart Screenshot on Entry and Exit
input int      InpScreenshotWidth   = 1920;  // Screenshot Width (pixels)
input int      InpScreenshotHeight  = 1080;  // Screenshot Height (pixels)

input group "=== Synchronization & Retry Settings ==="
input int      InpRetryIntervalSec  = 15;    // Retry Interval on Network Error (seconds)
input int      InpMaxBatchSize      = 15;    // Maximum Events per HTTP Dispatch
input bool     InpVerboseLogging    = true;  // Print Detailed Diagnostic Logs

//--- CONSTANTS & FILE STORAGE
#define QUEUE_FILENAME "TradeJournal_EventQueue.txt"
#define HTTP_TIMEOUT_MS 10000

//--- EVENT STRUCTURE
struct TradeJournalEvent
{
   string   idempotencyKey;
   string   eventType;        // ORDER_OPEN, POSITION_FILLED, SL_MODIFIED, TP_MODIFIED, PARTIAL_CLOSE, POSITION_CLOSED
   long     positionTicket;
   long     orderTicket;
   long     dealTicket;
   string   symbol;
   string   direction;        // LONG or SHORT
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

//--- GLOBAL STATE
bool     g_isConfigured = false;
datetime g_lastRetryTime = 0;
long     g_accountNumber = 0;
string   g_brokerServer = "";

//+------------------------------------------------------------------+
//| Expert initialization function                                   |
//+------------------------------------------------------------------+
int OnInit()
{
   g_accountNumber = AccountInfoInteger(ACCOUNT_LOGIN);
   g_brokerServer  = AccountInfoString(ACCOUNT_SERVER);

   Print("==================================================================");
   Print("TradeJournalConnector EA v3.00 Initializing...");
   Print("Account: ", g_accountNumber, " | Server: ", g_brokerServer);

   // Validation of configuration
   if(StringLen(InpIngestToken) < 16 || InpIngestToken == "YOUR_TOKEN_HERE")
   {
      Print("WARNING: Valid InpIngestToken not provided. EA will queue events locally but cannot sync to cloud.");
      Print("Please generate a token in TradeJournal -> Connections -> MT5 Desktop Connector.");
      g_isConfigured = false;
   }
   else
   {
      g_isConfigured = true;
      Print("Configuration verified. Authenticated cloud ingestion active.");
   }

   Print("Durable queue file: MQL5\\Files\\", QUEUE_FILENAME);
   Print("CRITICAL: Ensure '", InpApiEndpoint, "' is added to MT5 Tools -> Options -> Expert Advisors -> Allow WebRequest.");
   Print("==================================================================");

   // Dispatch any pending events stored in queue from previous session
   EventSetTimer(InpRetryIntervalSec);
   ProcessDurableQueue();

   return(INIT_SUCCEEDED);
}

//+------------------------------------------------------------------+
//| Expert deinitialization function                                 |
//+------------------------------------------------------------------+
void OnDeinit(const int reason)
{
   EventKillTimer();
   Print("TradeJournalConnector EA stopped. Reason code: ", reason);
}

//+------------------------------------------------------------------+
//| Periodic Timer Handler (Queue Retry & Heartbeat)                 |
//+------------------------------------------------------------------+
void OnTimer()
{
   if(!g_isConfigured) return;

   // Attempt to flush pending events in queue
   ProcessDurableQueue();
}

//+------------------------------------------------------------------+
//| Core MQL5 Trade Transaction Event Handler                        |
//+------------------------------------------------------------------+
void OnTradeTransaction(const MqlTradeTransaction &trans,
                        const MqlTradeRequest &request,
                        const MqlTradeResult &result)
{
   // Filter for relevant transaction types
   if(trans.type == TRADE_TRANSACTION_DEAL_ADD)
   {
      HandleDealAdd(trans.deal);
   }
   else if(trans.type == TRADE_TRANSACTION_ORDER_UPDATE)
   {
      HandleOrderUpdate(trans.order);
   }
}

//+------------------------------------------------------------------+
//| Handle Deal Execution (Entry, Partial Exit, or Full Exit)         |
//+------------------------------------------------------------------+
void HandleDealAdd(const ulong dealTicket)
{
   if(dealTicket == 0) return;

   // Select deal from history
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
   datetime time  = (datetime)HistoryDealGetInteger(dealTicket, DEAL_TIME);

   // Filter only BUY and SELL deals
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

   // Direction
   if(dealType == DEAL_TYPE_BUY)
      ev.direction = (dealEntry == DEAL_ENTRY_OUT) ? "SHORT" : "LONG";
   else
      ev.direction = (dealEntry == DEAL_ENTRY_OUT) ? "LONG" : "SHORT";

   // Stop Loss & Take Profit from current position if still open
   if(PositionSelectByTicket(posId))
   {
      ev.stopLoss   = PositionGetDouble(POSITION_SL);
      ev.takeProfit = PositionGetDouble(POSITION_TP);
   }

   // Deterministic Idempotency Key: deal_{account}_{ticket}_{timestamp}
   ev.idempotencyKey = StringFormat("deal_%d_%d_%d", g_accountNumber, dealTicket, (long)time);

   // Determine Event Nature
   if(dealEntry == DEAL_ENTRY_IN)
   {
      ev.eventType = "POSITION_FILLED";
      if(InpCaptureScreenshots)
         ev.screenshotName = CaptureAndUploadChartScreenshot("ENTRY", posId, sym);
      Print("Recorded ENTRY deal: Ticket #", dealTicket, " | Pos #", posId, " | ", sym, " | Vol: ", vol);

      // Trigger historical candle synchronization for M1, M5, M15
      if(InpSyncHistoryBars)
      {
         SyncTradeHistoricalCandles(sym, time, posId);
      }
   }
   else if(dealEntry == DEAL_ENTRY_OUT)
   {
      // Check if position still has remaining volume open
      bool stillOpen = PositionSelectByTicket(posId);
      if(stillOpen && PositionGetDouble(POSITION_VOLUME) > 0.0001)
      {
         ev.eventType = "PARTIAL_CLOSE";
         Print("Recorded PARTIAL CLOSE deal: Ticket #", dealTicket, " | Pos #", posId, " | Profit: $", profit);
      }
      else
      {
         ev.eventType = "POSITION_CLOSED";
         if(InpCaptureScreenshots)
            ev.screenshotName = CaptureAndUploadChartScreenshot("EXIT", posId, sym);
         Print("Recorded FULL CLOSE deal: Ticket #", dealTicket, " | Pos #", posId, " | Profit: $", profit);

         // Sync closing candles covering the full trade life cycle
         if(InpSyncHistoryBars)
         {
            SyncTradeHistoricalCandles(sym, time, posId);
         }
      }
   }
   else
   {
      return;
   }

   // Append to local durable queue file
   AppendEventToQueue(ev);

   // Immediately attempt transmission
   ProcessDurableQueue();
}

//+------------------------------------------------------------------+
//| Handle Order Update (SL/TP modification)                         |
//+------------------------------------------------------------------+
void HandleOrderUpdate(const ulong orderTicket)
{
   if(orderTicket == 0) return;
   if(!OrderSelect(orderTicket)) return;

   long orderState = OrderGetInteger(ORDER_STATE);
   long posId      = OrderGetInteger(ORDER_POSITION_ID);
   if(posId == 0) return;

   double sl = OrderGetDouble(ORDER_SL);
   double tp = OrderGetDouble(ORDER_TP);

   TradeJournalEvent ev;
   ZeroMemory(ev);
   ev.eventType      = "SL_MODIFIED";
   ev.positionTicket = posId;
   ev.orderTicket    = orderTicket;
   ev.symbol         = OrderGetString(ORDER_SYMBOL);
   ev.stopLoss       = sl;
   ev.takeProfit     = tp;
   ev.eventTime      = TimeCurrent();
   ev.idempotencyKey = StringFormat("ord_%d_%d_%d", g_accountNumber, orderTicket, (long)ev.eventTime);

   AppendEventToQueue(ev);
   ProcessDurableQueue();
}

//+------------------------------------------------------------------+
//| Capture & Upload Chart Screenshot                                |
//+------------------------------------------------------------------+
string CaptureAndUploadChartScreenshot(string tag, long positionId, string symbol)
{
   string filename = StringFormat("TJ_%s_%s_%d_%d.png", symbol, tag, positionId, (long)TimeCurrent());
   if(ChartScreenShot(0, filename, InpScreenshotWidth, InpScreenshotHeight, ALIGN_RIGHT))
   {
      if(InpVerboseLogging)
         Print("Captured chart screenshot: MQL5\\Files\\", filename);

      // Upload binary image in base64 format to edge ingestion endpoint
      UploadScreenshotFile(filename, tag, positionId, symbol);
      return filename;
   }
   return "";
}

//+------------------------------------------------------------------+
//| Upload Screenshot Image to Supabase Cloud Ingestion               |
//+------------------------------------------------------------------+
bool UploadScreenshotFile(string filename, string tag, long positionId, string symbol)
{
   if(!g_isConfigured) return false;

   int fileHandle = FileOpen(filename, FILE_READ|FILE_BIN);
   if(fileHandle == INVALID_HANDLE)
   {
      if(InpVerboseLogging)
         Print("Cannot open screenshot file for reading: ", filename);
      return false;
   }

   ulong fileSize = FileSize(fileHandle);
   if(fileSize == 0 || fileSize > 10 * 1024 * 1024) // 10MB limit
   {
      FileClose(fileHandle);
      return false;
   }

   uchar fileBytes[];
   ArrayResize(fileBytes, (int)fileSize);
   FileReadArray(fileHandle, fileBytes, 0, (int)fileSize);
   FileClose(fileHandle);

   // Encode image bytes to Base64
   uchar base64Bytes[];
   uchar key[] = {0};
   if(CryptEncode(CRYPT_BASE64, fileBytes, key, base64Bytes) <= 0)
   {
      Print("Base64 screenshot encoding failed for ", filename);
      return false;
   }

   string base64Str = CharArrayToString(base64Bytes, 0, WHOLE_ARRAY, CP_UTF8);

   // Construct screenshot upload JSON payload
   string json = "{\n";
   json += "  \"action\": \"screenshot_upload\",\n";
   json += StringFormat("  \"account_number\": \"%d\",\n", g_accountNumber);
   json += StringFormat("  \"position_ticket\": \"%d\",\n", positionId);
   json += StringFormat("  \"symbol\": \"%s\",\n", symbol);
   json += StringFormat("  \"screenshot_type\": \"%s\",\n", tag);
   json += StringFormat("  \"filename\": \"%s\",\n", filename);
   json += StringFormat("  \"timestamp\": %d,\n", (long)TimeCurrent());
   json += StringFormat("  \"image_base64\": \"%s\"\n", base64Str);
   json += "}";

   string headers = "Content-Type: application/json\r\n" +
                    "Authorization: Bearer " + InpIngestToken + "\r\n";

   char postData[];
   char resultData[];
   string resultHeaders;
   StringToCharArray(json, postData, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(postData, ArraySize(postData) - 1);

   ResetLastError();
   int res = WebRequest("POST", InpApiEndpoint, headers, HTTP_TIMEOUT_MS, postData, resultData, resultHeaders);
   if(res == 200 || res == 201)
   {
      if(InpVerboseLogging)
         Print("Screenshot upload succeeded for ", filename);
      return true;
   }
   else
   {
      Print("Screenshot upload failed. HTTP code: ", res, " | Error: ", GetLastError());
      return false;
   }
}

//+------------------------------------------------------------------+
//| Retrieve and Sync Historical Candles for M1, M5, M15 Timeframes   |
//+------------------------------------------------------------------+
void SyncTradeHistoricalCandles(string symbol, datetime tradeTime, long positionId)
{
   if(!g_isConfigured || !InpSyncHistoryBars) return;

   // Synchronize for M1, M5, and M15 timeframes
   UploadTimeframeBars(symbol, PERIOD_M1,  "M1",  tradeTime, positionId);
   UploadTimeframeBars(symbol, PERIOD_M5,  "M5",  tradeTime, positionId);
   UploadTimeframeBars(symbol, PERIOD_M15, "M15", tradeTime, positionId);
}

//+------------------------------------------------------------------+
//| Extract Bounded Rates and Dispatch Batch to Cloud                |
//+------------------------------------------------------------------+
bool UploadTimeframeBars(string symbol, ENUM_TIMEFRAMES period, string tfLabel, datetime targetTime, long positionId)
{
   // Determine bar index for targetTime
   int barShift = iBarShift(symbol, period, targetTime, false);
   if(barShift < 0) barShift = 0;

   int startShift = barShift + InpContextBarsBefore;
   int barsToCopy = MathMin(InpMaxBarsPerBatch, startShift + 50);

   MqlRates rates[];
   ArraySetAsSeries(rates, true);

   int copied = CopyRates(symbol, period, 0, barsToCopy, rates);
   if(copied <= 0)
   {
      if(InpVerboseLogging)
         Print("CopyRates returned no bars for ", symbol, " ", tfLabel, ". Error: ", GetLastError());
      return false;
   }

   // Format JSON candle batch
   string json = "{\n";
   json += "  \"action\": \"candle_batch\",\n";
   json += StringFormat("  \"account_number\": \"%d\",\n", g_accountNumber);
   json += StringFormat("  \"position_ticket\": \"%d\",\n", positionId);
   json += StringFormat("  \"symbol\": \"%s\",\n", symbol);
   json += StringFormat("  \"timeframe\": \"%s\",\n", tfLabel);
   json += StringFormat("  \"bar_count\": %d,\n", copied);
   json += "  \"bars\": [\n";

   // Traverse in chronological order (from oldest to newest)
   for(int i = copied - 1; i >= 0; i--)
   {
      json += "    {\n";
      json += StringFormat("      \"time\": %d,\n", (long)rates[i].time);
      json += StringFormat("      \"open\": %.5f,\n", rates[i].open);
      json += StringFormat("      \"high\": %.5f,\n", rates[i].high);
      json += StringFormat("      \"low\": %.5f,\n", rates[i].low);
      json += StringFormat("      \"close\": %.5f,\n", rates[i].close);
      json += StringFormat("      \"volume\": %d\n", (long)rates[i].tick_volume);
      json += "    }";
      if(i > 0) json += ",";
      json += "\n";
   }

   json += "  ]\n";
   json += "}";

   string headers = "Content-Type: application/json\r\n" +
                    "Authorization: Bearer " + InpIngestToken + "\r\n";

   char postData[];
   char resultData[];
   string resultHeaders;
   StringToCharArray(json, postData, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(postData, ArraySize(postData) - 1);

   ResetLastError();
   int res = WebRequest("POST", InpApiEndpoint, headers, HTTP_TIMEOUT_MS, postData, resultData, resultHeaders);
   if(res == 200 || res == 201)
   {
      if(InpVerboseLogging)
         Print("Synced ", copied, " historical ", tfLabel, " bars for ", symbol);
      return true;
   }
   else
   {
      Print("Failed to sync ", tfLabel, " candles. HTTP: ", res, " | Error: ", GetLastError());
      return false;
   }
}

//+------------------------------------------------------------------+
//| Serialize & Append Event to Local Durable Disk Queue             |
//+------------------------------------------------------------------+
void AppendEventToQueue(const TradeJournalEvent &ev)
{
   int fileHandle = FileOpen(QUEUE_FILENAME, FILE_READ|FILE_WRITE|FILE_TXT|FILE_ANSI|FILE_COMMON);
   if(fileHandle == INVALID_HANDLE)
   {
      fileHandle = FileOpen(QUEUE_FILENAME, FILE_WRITE|FILE_TXT|FILE_ANSI|FILE_COMMON);
      if(fileHandle == INVALID_HANDLE)
      {
         Print("ERROR: Cannot open queue file on disk! Error: ", GetLastError());
         return;
      }
   }

   FileSeek(fileHandle, 0, SEEK_END);

   // Delimited row format:
   // key|type|posId|ordId|dealId|sym|dir|vol|price|sl|tp|profit|comm|swap|time|screenshot
   string line = StringFormat("%s|%s|%d|%d|%d|%s|%s|%.2f|%.5f|%.5f|%.5f|%.2f|%.2f|%.2f|%d|%s\r\n",
      ev.idempotencyKey,
      ev.eventType,
      ev.positionTicket,
      ev.orderTicket,
      ev.dealTicket,
      ev.symbol,
      ev.direction,
      ev.volume,
      ev.price,
      ev.stopLoss,
      ev.takeProfit,
      ev.profit,
      ev.commission,
      ev.swap,
      (long)ev.eventTime,
      ev.screenshotName
   );

   FileWriteString(fileHandle, line);
   FileClose(fileHandle);
}

//+------------------------------------------------------------------+
//| Read & Transmit Events from Durable Queue to HTTPS Endpoint       |
//+------------------------------------------------------------------+
void ProcessDurableQueue()
{
   if(!g_isConfigured) return;

   int fileHandle = FileOpen(QUEUE_FILENAME, FILE_READ|FILE_TXT|FILE_ANSI|FILE_COMMON);
   if(fileHandle == INVALID_HANDLE) return;

   string lines[];
   int count = 0;

   while(!FileIsEnding(fileHandle))
   {
      string line = FileReadString(fileHandle);
      StringTrimLeft(line);
      StringTrimRight(line);
      if(StringLen(line) > 10)
      {
         ArrayResize(lines, count + 1);
         lines[count] = line;
         count++;
      }
   }
   FileClose(fileHandle);

   if(count == 0) return;

   // Process in batches up to InpMaxBatchSize
   int batchLimit = MathMin(count, InpMaxBatchSize);
   string jsonPayload = BuildBatchJson(lines, batchLimit);

   // HTTP Headers
   string headers = "Content-Type: application/json\r\n" +
                    "Authorization: Bearer " + InpIngestToken + "\r\n";

   char postData[];
   char resultData[];
   string resultHeaders;
   StringToCharArray(jsonPayload, postData, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(postData, ArraySize(postData) - 1); // remove null terminator

   ResetLastError();
   int res = WebRequest("POST", InpApiEndpoint, headers, HTTP_TIMEOUT_MS, postData, resultData, resultHeaders);

   if(res == 200 || res == 201)
   {
      string responseStr = CharArrayToString(resultData, 0, WHOLE_ARRAY, CP_UTF8);
      if(InpVerboseLogging)
         Print("Sync Success! Server Ack: ", responseStr);

      // Remove dispatched events from file by rewriting remaining lines
      RewriteQueueFile(lines, batchLimit, count);
   }
   else
   {
      int err = GetLastError();
      Print("HTTP Dispatch Failed! Status Code: ", res, " | MQL5 Error: ", err);
      if(err == 4060)
      {
         Print("CRITICAL: URL '", InpApiEndpoint, "' is not allowed in MT5 WebRequest settings!");
      }
   }
}

//+------------------------------------------------------------------+
//| Construct Safe JSON Payload for Edge Function Ingestion          |
//+------------------------------------------------------------------+
string BuildBatchJson(const string &lines[], int count)
{
   string json = "{\n";
   json += "  \"action\": \"event_batch\",\n";
   json += StringFormat("  \"account_label\": \"%s\",\n", InpAccountLabel);
   json += StringFormat("  \"account_number\": \"%d\",\n", g_accountNumber);
   json += StringFormat("  \"broker_server\": \"%s\",\n", g_brokerServer);
   json += StringFormat("  \"terminal_build\": %d,\n", (int)TerminalInfoInteger(TERMINAL_BUILD));
   json += "  \"events\": [\n";

   for(int i = 0; i < count; i++)
   {
      string fields[];
      StringSplit(lines[i], '|', fields);
      if(ArraySize(fields) < 16) continue;

      json += "    {\n";
      json += StringFormat("      \"idempotency_key\": \"%s\",\n", fields[0]);
      json += StringFormat("      \"event_type\": \"%s\",\n", fields[1]);
      json += StringFormat("      \"position_ticket\": \"%s\",\n", fields[2]);
      json += StringFormat("      \"order_ticket\": \"%s\",\n", fields[3]);
      json += StringFormat("      \"deal_ticket\": \"%s\",\n", fields[4]);
      json += StringFormat("      \"symbol\": \"%s\",\n", fields[5]);
      json += StringFormat("      \"direction\": \"%s\",\n", fields[6]);
      json += StringFormat("      \"volume\": %s,\n", fields[7]);
      json += StringFormat("      \"price\": %s,\n", fields[8]);
      json += StringFormat("      \"stop_loss\": %s,\n", fields[9]);
      json += StringFormat("      \"take_profit\": %s,\n", fields[10]);
      json += StringFormat("      \"profit\": %s,\n", fields[11]);
      json += StringFormat("      \"commission\": %s,\n", fields[12]);
      json += StringFormat("      \"swap\": %s,\n", fields[13]);
      json += StringFormat("      \"timestamp\": %s,\n", fields[14]);
      json += StringFormat("      \"screenshot_name\": \"%s\"\n", fields[15]);
      json += "    }";
      if(i < count - 1) json += ",";
      json += "\n";
   }

   json += "  ]\n";
   json += "}";
   return json;
}

//+------------------------------------------------------------------+
//| Rewrite Queue File Discarding Dispatched Events                  |
//+------------------------------------------------------------------+
void RewriteQueueFile(const string &lines[], int removedCount, int totalCount)
{
   int fileHandle = FileOpen(QUEUE_FILENAME, FILE_WRITE|FILE_TXT|FILE_ANSI|FILE_COMMON);
   if(fileHandle == INVALID_HANDLE) return;

   for(int i = removedCount; i < totalCount; i++)
   {
      FileWriteString(fileHandle, lines[i] + "\r\n");
   }
   FileClose(fileHandle);
}
//+------------------------------------------------------------------+
