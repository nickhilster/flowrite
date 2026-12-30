import { worker } from '../shared/protocol';
void worker({type:'active'}).catch(()=>{});
