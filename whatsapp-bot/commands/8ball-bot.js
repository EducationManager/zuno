export default 
{
    name: '8ball-censurado',
    description: 'Es 8ball pero menos imbecil',
    async run ({ reply, args, client, from })
    {
        if (!args || args.length === 0)
        {
            await reply("/8ball-censura: (Tu linda pregunta :3");
            return;
        }


        if (args === "randomNumber")
        {
            reply(`Tu numero aleatorio es: ${Math.random() * 100}`);
        }

    }
}