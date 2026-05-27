export function sendSuccess(res, data, statusCode = 200) {
  res.status(statusCode).json({ data });
}

export function sendList(res, rows, total, page, limit, statusCode = 200) {
  res.status(statusCode).json({
    data: rows,
    total,
    page,
    limit
  });
}

export function sendError(res, statusCode, code, message) {
  res.status(statusCode).json({
    error: code,
    message
  });
}
