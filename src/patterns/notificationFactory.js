// FACTORY METHOD pattern (creational): an abstract creator defines notify() and delegates
// the choice of concrete Notification to subclasses via createNotification().
class Notification {
  constructor(payload) { this.payload = payload; }
  toEmail() { throw new Error('not implemented'); }
}

class MembershipDecisionNotification extends Notification {
  toEmail() {
    const { email, name, decision } = this.payload;
    const approved = decision === 'APPROVED';
    return {
      to: email,
      subject: approved ? 'Your NAKSA membership was approved' : 'Update on your NAKSA membership application',
      text: approved
        ? `Dear ${name}, your membership has been approved. You can now log in as a member.`
        : `Dear ${name}, your membership application was not approved. Please contact the association for details.`,
    };
  }
}

class ElectionResultNotification extends Notification {
  toEmail() {
    const { email, name, electionName } = this.payload;
    return {
      to: email,
      subject: `Results published: ${electionName}`,
      text: `Dear ${name}, the final ranking for "${electionName}" is now available on NAKSA Connect.`,
    };
  }
}

class NotificationCreator {
  createNotification() { throw new Error('not implemented'); } // the factory method
  async notify(payload, mailer) {
    const notification = this.createNotification(payload);
    await mailer.send(notification.toEmail());
  }
}

class MembershipDecisionCreator extends NotificationCreator {
  createNotification(payload) { return new MembershipDecisionNotification(payload); }
}
class ElectionResultCreator extends NotificationCreator {
  createNotification(payload) { return new ElectionResultNotification(payload); }
}

const CREATORS = {
  MEMBERSHIP_DECISION: MembershipDecisionCreator,
  ELECTION_RESULT: ElectionResultCreator,
};

function creatorFor(type) {
  const Creator = CREATORS[type];
  if (!Creator) throw new Error(`Unknown notification type: ${type}`);
  return new Creator();
}

module.exports = {
  Notification, NotificationCreator, MembershipDecisionNotification,
  ElectionResultNotification, creatorFor,
};
