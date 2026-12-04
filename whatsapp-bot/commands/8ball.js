export default {
  // Si el cargador busca comandos por nombre de archivo, quizá espere "8ball" en vez de "8 Ball".
  name: '8ball',
  description: 'pregunta lo que quieras y la bola magica te responderá',
  async run ({reply, args}) {
    if (!args || args.length === 0)
    {
      await reply(`Ingresa : /8ball (tu maldita pregunta) pedazo de imbecil`);
      return;
    }



    const re1 = ['Si', 'No', 'Si, es muy obvio hasta es estupido preguntarlo', 'No, es muy obvio hasta es estupido preguntarlo', 'Obviamente si', 'Obviamente si estupido', 'Obviamente no', 'Obviamente no estupido', 'Agarra la pala y deja de preguntar pendejadas'];
    const re = re1[Math.floor(Math.random() * re1.length)];

    await reply(`🎱 8 Ball dice: ${re}`);
  }
};

