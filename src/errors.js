class AppError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
  }
}
class ValidationError extends AppError { constructor(m) { super(m, 400); } }
class UnauthorizedError extends AppError { constructor(m = 'Authentication required') { super(m, 401); } }
class ForbiddenError extends AppError { constructor(m = 'You are not allowed to do this') { super(m, 403); } }
class NotFoundError extends AppError { constructor(m = 'Not found') { super(m, 404); } }
class ConflictError extends AppError { constructor(m) { super(m, 409); } }
class InvalidTransitionError extends ConflictError {
  constructor(state, action) { super(`Cannot ${action} an election that is ${state}`); }
}
class DuplicateVoteError extends ConflictError {
  constructor() { super('You have already voted in this election'); }
}
module.exports = {
  AppError, ValidationError, UnauthorizedError, ForbiddenError,
  NotFoundError, ConflictError, InvalidTransitionError, DuplicateVoteError,
};
