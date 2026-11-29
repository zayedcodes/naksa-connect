// OBSERVER pattern (behavioral): services emit domain events; subscribers (e.g. email sending)
// react without the service knowing about them. A failing subscriber never breaks the emitter.
class EventBus {
  constructor(onError = (e) => console.error('Event handler failed:', e.message)) {
    this.handlers = {};
    this.onError = onError;
  }
  on(event, handler) {
    (this.handlers[event] = this.handlers[event] || []).push(handler);
  }
  async emit(event, payload) {
    for (const handler of this.handlers[event] || []) {
      try { await handler(payload); } catch (err) { this.onError(err); }
    }
  }
}
module.exports = { EventBus };
