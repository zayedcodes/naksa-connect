const { creatorFor } = require('../src/patterns/notificationFactory');
const { EventBus } = require('../src/events/eventBus');

describe('Notification factory method', () => {
  test('approval email is created and sent through the (mock) mailer', async () => {
    const mailer = { send: jest.fn().mockResolvedValue() };
    await creatorFor('MEMBERSHIP_DECISION').notify({ email: 'a@x.com', name: 'Rafi', decision: 'APPROVED' }, mailer);
    expect(mailer.send).toHaveBeenCalledTimes(1);
    expect(mailer.send.mock.calls[0][0]).toMatchObject({ to: 'a@x.com', subject: expect.stringContaining('approved') });
  });
  test('rejection email uses different wording', async () => {
    const mailer = { send: jest.fn() };
    await creatorFor('MEMBERSHIP_DECISION').notify({ email: 'a@x.com', name: 'Rafi', decision: 'REJECTED' }, mailer);
    expect(mailer.send.mock.calls[0][0].text).toContain('not approved');
  });
  test('unknown type throws', () => {
    expect(() => creatorFor('SMS')).toThrow('Unknown notification type');
  });
});

describe('Observer event bus', () => {
  test('notifies every subscriber', async () => {
    const bus = new EventBus();
    const a = jest.fn(); const b = jest.fn();
    bus.on('x', a); bus.on('x', b);
    await bus.emit('x', { n: 1 });
    expect(a).toHaveBeenCalledWith({ n: 1 });
    expect(b).toHaveBeenCalledWith({ n: 1 });
  });
  test('a failing subscriber does not stop the others or the emitter', async () => {
    const onError = jest.fn();
    const bus = new EventBus(onError);
    const ok = jest.fn();
    bus.on('x', () => { throw new Error('smtp down'); });
    bus.on('x', ok);
    await expect(bus.emit('x', {})).resolves.toBeUndefined();
    expect(ok).toHaveBeenCalled();
    expect(onError).toHaveBeenCalled();
  });
});
