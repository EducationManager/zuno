export default {
  name: 'pala',
  description: 'El usuario que la escriba sera maldecido con agarrar la pala.',
  async run({ msg, reply }) {
    await reply(
      '*Fuiste maldecido con agarrar la pala!*\n' +
        'debes mandarle este mensaje a algun amigo para romper la maldicion.\n\n\n\n\n\n' +
        '*¡Usa /palini para ver un algo especial!*'
    );
  }
};
