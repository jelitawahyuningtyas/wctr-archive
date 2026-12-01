export function requireAuth(request, response, next) {
  const user = request.session?.user;

  if (!user) {
    return response.status(401).json({
      status: "error",
      message: "Silakan login untuk mengakses resource ini.",
    });
  }

  request.user = user;
  return next();
}
