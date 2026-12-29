export interface PineToken {
  type: "plain" | "comment" | "directive" | "string" | "number" | "keyword" | "builtin";
  value: string;
}

const TOKEN_RE =
  /(\/\/@[^\n]*|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:ta|strategy|request|input|math|str|array|matrix|map|table|line|box|label|polyline|color|syminfo|timeframe|barstate|chart|session|ticker|color)\.[a-zA-Z0-9_]+\b|\b(?:if|else|for|to|by|while|switch|var|varip|type|method|import|export|as|and|or|not|true|false|na|return|break|continue|int|float|bool|string|series|simple|const|indicator|strategy|library|plot|plotshape|plotchar|plotarrow|plotcandle|plotbar|hline|fill|bgcolor|barcolor|alert|alertcondition|nz|fixnan|na|close|open|high|low|volume|time|bar_index|hl2|hlc3|ohlc4|hlcc4)\b|\b\d+(?:\.\d+)?\b)/g;

export function tokenizePineLine(line: string): PineToken[] {
  const tokens: PineToken[] = [];
  let lastIndex = 0;
  TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TOKEN_RE.exec(line)) !== null) {
    if (m.index > lastIndex) {
      tokens.push({ type: "plain", value: line.slice(lastIndex, m.index) });
    }
    const v = m[0];
    let type: PineToken["type"] = "plain";
    if (v.startsWith("//@")) type = "directive";
    else if (v.startsWith("//")) type = "comment";
    else if (v.startsWith('"') || v.startsWith("'")) type = "string";
    else if (/^\d/.test(v)) type = "number";
    else if (v.includes(".")) type = "builtin";
    else type = "keyword";
    tokens.push({ type, value: v });
    lastIndex = m.index + v.length;
  }
  if (lastIndex < line.length) {
    tokens.push({ type: "plain", value: line.slice(lastIndex) });
  }
  return tokens;
}
