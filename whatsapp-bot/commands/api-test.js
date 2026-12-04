
async function test(){
	const r = await fetch("https://gdbrowser.com/api/search/Bloodbath?count=1");
	const j = await r.json();
	console.log(j);
}
test();