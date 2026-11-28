export const validateBody = (schema) => (request, response, next) => {
  const { error, value } = schema.validate(request.body, {
    abortEarly: false,
    convert: true,
  });

  if (error) {
    return response.status(400).json({
      success: false,
      message: "Invalid request body",
      errors: error.details.map(({ message, path }) => ({
        field: path.join("."),
        message,
      })),
    });
  }

  request.validatedBody = value;
  return next();
};
