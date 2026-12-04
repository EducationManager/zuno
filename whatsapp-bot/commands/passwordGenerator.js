export default
{
    name: 'passGenerator',
    description: 'genera una contraseña segura.',
    async run ({reply, args})
    {
        const lista_pass = ['pera', 'manzana', 'uva', 'kiwi', 'banana', 'coco', 'sandia', 'guayaba']; 
        reply(`Tu contraseña es: ${Math.random() * lista_pass2.length} `);
    }
}