// Explicit contract doubles; no generated media or AI success claims.
import {afterEach,expect,test,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import CompleteMyLook,{accessorySuggestions} from '../app/components/CompleteMyLook';
afterEach(()=>{cleanup();vi.restoreAllMocks()});
const snapshot={name:'Saved dress',color:'#779988',neckline:'Square',sleeves:'Full',inspiration_id:'i1'};
function fixture(){
 let records:any[]=[];
 const palette={subtype:'Light Spring',colors:[{name:'Peach',hex:'#ffccaa'}],favorites:[{name:'Peach',hex:'#ffccaa'}]};
 const api=vi.fn(async(path:string,method='GET',body?:any,raw?:boolean)=>{
  if(raw)return new Blob(['contract image'],{type:'image/png'});
  if(path==='/complete-looks/options')return {designs:[{id:'d1',name:'Saved dress',versions:[{version:1,snapshot,image:'/inspirations/i1/image'}]}],beauty_looks:[{id:'b1',name:'Saved rose',available:true,image:'/beauty/looks/b1/image'}],tryons:[],palette};
  if(path==='/complete-looks'&&method==='POST'){const value={...body,id:'l1',design_snapshot:snapshot,palette_snapshot:palette,created:'2026-11-26',updated:'2026-11-26',media:{outfit:'/linked/outfit',makeup:'/linked/makeup'},design_available:true};records=[value];return value}
  if(path==='/complete-looks')return records;
  if(path==='/complete-looks/l1'&&method==='PUT'){records=[{...records[0],...body}];return records[0]}
  if(path==='/complete-looks/l1'&&method==='DELETE'){records=[];return {status:'deleted'}}
  if(path==='/complete-looks/l1')return records[0];
  throw Error('Unexpected contract call '+path);
 });return api;
}

test('combines persisted selections, saves, reopens, edits and deletes',async()=>{
 URL.createObjectURL=vi.fn(()=>'blob:fixture');URL.revokeObjectURL=vi.fn();vi.spyOn(window,'confirm').mockReturnValue(true);
 const api=fixture(),source=vi.fn();render(<CompleteMyLook api={api} token="fixture" onAuth={()=>{}} onSource={source}/>);
 await screen.findByRole('option',{name:'Saved dress'});
 fireEvent.change(screen.getByLabelText('Saved garment design'),{target:{value:'d1'}});
 fireEvent.change(screen.getByLabelText('Saved makeup look'),{target:{value:'b1'}});
 fireEvent.click(screen.getByRole('button',{name:'Use saved color preferences'}));
 fireEvent.click(screen.getByRole('button',{name:'Suggest coordinating colors'}));
 expect((screen.getByRole('checkbox',{name:'Hijab / scarf'}) as HTMLInputElement).checked).toBe(false);
 fireEvent.click(screen.getByRole('checkbox',{name:'Hijab / scarf'}));
 fireEvent.click(screen.getByRole('button',{name:'Suggest coordinating colors'}));
 expect((screen.getByRole('checkbox',{name:'Hijab / scarf'}) as HTMLInputElement).checked).toBe(true);
 fireEvent.change(screen.getByLabelText('Bag color'),{target:{value:'#112233'}});
 fireEvent.change(screen.getByLabelText('Occasion'),{target:{value:'Dinner'}});
 fireEvent.click(screen.getByRole('button',{name:'Save complete look'}));
 await screen.findByText('Complete look saved privately.');
 expect(api).toHaveBeenCalledWith('/complete-looks','POST',expect.objectContaining({design_id:'d1',design_version:1,beauty_look_id:'b1',occasion:'Dinner',palette_action:'current'}));
 fireEvent.click(screen.getByRole('button',{name:'Open My complete look'}));
 await screen.findByText('Saved combination reopened with its garment and palette snapshots.');
 fireEvent.change(screen.getByLabelText('Look notes'),{target:{value:'Editable notes'}});
 fireEvent.click(screen.getByRole('button',{name:'Save look changes'}));
 await screen.findByText('Complete look saved privately.');
 fireEvent.click(screen.getByRole('button',{name:'Return to Beauty Studio'}));expect(source).toHaveBeenCalledWith('beauty','b1');
 fireEvent.click(screen.getByRole('button',{name:'Delete My complete look'}));
 await screen.findByText('Complete look deleted; source records preserved.');
});

test('a source handoff preserves other selections and uses the selected saved record',async()=>{
 const api=fixture();const props={api,token:'fixture',onAuth:()=>{},onSource:()=>{}};
 const view=render(<CompleteMyLook {...props} handoff={{design_id:'d1',design_version:1,sequence:1}}/>);
 await screen.findByRole('option',{name:'Saved dress'});
 fireEvent.change(screen.getByLabelText('Occasion'),{target:{value:'Eid'}});
 view.rerender(<CompleteMyLook {...props} handoff={{beauty_look_id:'b1',sequence:2}}/>);
 expect((screen.getByLabelText('Saved garment design') as HTMLSelectElement).value).toBe('d1');
 expect((screen.getByLabelText('Saved makeup look') as HTMLSelectElement).value).toBe('b1');
 expect((screen.getByLabelText('Occasion') as HTMLInputElement).value).toBe('Eid');
});

test('coordination suggestions use preferences and outfit color, without products',()=>{
 const values=accessorySuggestions('#112233',{favorites:[{name:'Peach',hex:'#ffccaa'}]});
 expect(values.find(v=>v.role==='bag')?.hex).toBe('#ffccaa');
 expect(values.find(v=>v.role==='glasses')?.hex).toBe('#112233');
 expect(values.find(v=>v.role==='scarf')?.enabled).toBe(false);
});
