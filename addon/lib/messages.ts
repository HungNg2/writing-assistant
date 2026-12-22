import type {
  CorrectRequest,
  CorrectResult,
  ErrorCode,
  LookupRequest,
  LookupResult,
  ProviderInfo,
  RewriteRequest,
  RewriteResult,
} from "@writing-assistant/shared";

/** Kept in storage.local. Only the background and the extension's own pages read it. */
export type Settings = {
  serverUrl: string;
  token: string;
  /** Null: the first AI on the server's list. */
  provider: string | null;
  disabledSites: string[];
  /** Answers with made-up samples and calls no server. */
  demo: boolean;
};
export const DEFAULT_SETTINGS: Settings = { serverUrl: "", token: "", provider: null, disabledSites: [], demo: false };

// The background adds the AI, so a page's content script never has to know the settings.
export type Ask =
  | { action: "enabled" }
  | { action: "options" }
  | { action: "providers" }
  | { action: "choose"; provider: string }
  | { action: "lookup"; body: Omit<LookupRequest, "provider"> }
  | { action: "correct"; body: Omit<CorrectRequest, "provider"> }
  | { action: "rewrite"; body: Omit<RewriteRequest, "provider"> };

export type Answers = {
  enabled: boolean;
  options: null;
  providers: { list: ProviderInfo[]; chosen: string };
  choose: null;
  lookup: LookupResult;
  correct: CorrectResult;
  rewrite: RewriteResult;
};

export type Problem = ErrorCode | "offline" | "not_configured" | "reloaded";
export type Reply<T> = { ok: true; value: T } | { ok: false; error: Problem };
export type Asker = <A extends Ask>(ask: A) => Promise<Reply<Answers[A["action"]]>>;

export function problemText(problem: Problem, ai: string): string {
  switch (problem) {
    case "not_configured": return "Chưa cài địa chỉ server. Mở cài đặt.";
    case "offline": return "Không tới được server.";
    case "reloaded": return "Addon vừa được cập nhật. Hãy tải lại trang này.";
    case "unauthorized": return "Mã truy cập không đúng. Mở cài đặt.";
    case "too_long": return "Đoạn này quá dài (tối đa 2.000 ký tự).";
    case "daily_limit": return "Đã hết lượt dùng hôm nay.";
    case "unknown_provider": return "AI đang chọn không còn trên server. Hãy chọn AI khác.";
    case "provider_key": return `${ai} từ chối API key trên server.`;
    case "provider_quota": return `${ai} đã hết hạn mức. Thử AI khác.`;
    case "provider_timeout": return `${ai} trả lời quá 20 giây.`;
    default: return `${ai} gặp lỗi. Thử lại hoặc đổi AI khác.`;
  }
}

/** The origins the extension may run on and call. Text never travels over plain http, except to this computer. */
export const ORIGINS = ["https://*/*", "http://localhost/*", "http://127.0.0.1/*"];

export function isServerUrl(value: string): boolean {
  const url = URL.parse(value);
  return url !== null && (url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)));
}
