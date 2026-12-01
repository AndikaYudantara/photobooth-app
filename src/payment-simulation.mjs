export function createPaymentSimulation(getState, startSession) {
  let paid = false;
  let pending = false;

  return {
    get paid() {
      return paid;
    },
    async pay() {
      if (paid)
        throw new Error('This simulated payment has already been used.');
      if (pending)
        throw new Error('The simulated payment is already being processed.');
      pending = true;
      try {
        const state = getState();
        if (state.sessionName)
          throw new Error(
            'End the current session before starting the simulation.',
          );
        if (state.service !== 'ready' || !state.connected)
          throw new Error('Connect the camera before starting the simulation.');
        await startSession('Photobox simulation');
        paid = true;
      } finally {
        pending = false;
      }
    },
  };
}
