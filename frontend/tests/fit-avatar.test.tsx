// UI contract test doubles; no claim of body reconstruction or model inference.
import {afterEach,expect,test,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import FitAvatar from '../app/components/FitAvatar';
afterEach(cleanup);
test('avatar requires explicit height and saves selected measurement version and view',async()=>{
 const profiles=[{id:'m1',name:'Fit',version:2,bust:90,waist:75,hip:100,shoulder:38,length:105}];
 const api=vi.fn(async(path:string,method?:string,body?:any)=>method==='POST'?{...body,id:'a1',measurements:profiles[0]}:[]);
 render(<FitAvatar profiles={profiles} design={{color:'#779977',silhouette:'A-line'}} api={api} token="test"/>);
 const save=screen.getByRole('button',{name:'Save avatar settings'}) as HTMLButtonElement;
 expect(save.disabled).toBe(true);
 fireEvent.change(screen.getByLabelText('Height (cm)'),{target:{value:'165'}});
 fireEvent.click(screen.getByRole('button',{name:'side view'}));
 expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/Approximate side.*version 2/);
 fireEvent.click(save);
 await screen.findByText('Avatar settings saved with this measurement snapshot.');
 expect(api).toHaveBeenCalledWith('/avatars','POST',{measurement_id:'m1',height_cm:165,view:'side',base:'neutral'});
 fireEvent.click(screen.getByRole('button',{name:'Reset view'}));
 expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/Approximate front/);
});
