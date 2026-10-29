export function chessError(code: string, statusCode = 400): never {
  throw Object.assign(new Error(code), { statusCode, publicCode: code });
}
