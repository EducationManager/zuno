export default
{
    name: 'randomnumber',
    description: 'Genera un numero random entre 0 y 1000',
    async run({ reply, args }) 
    {
        if (!args || args.length === 0) return reply("Debes ingresar: /randomnumber (Tu numero asignación)");
        reply(`Tu numero aleatorio/random es:${Math.random() * args.length}`);
    }
}