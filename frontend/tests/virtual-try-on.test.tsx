// Explicit API/image doubles: these contract tests are not live inference evidence.
import {afterEach,expect,test,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import VirtualTryOn from '../app/components/VirtualTryOn';

const originalCreate=URL.createObjectURL;
const originalRevoke=URL.revokeObjectURL;
afterEach(()=>{
 cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();
 URL.createObjectURL=originalCreate;URL.revokeObjectURL=originalRevoke;
});

function setup(status:Record<string,any>, jobState:Record<string,any>|null=null){
 URL.createObjectURL=vi.fn(()=>'blob:test') as any;URL.revokeObjectURL=vi.fn() as any;
 const calls:string[]=[];
 let job:any=jobState?{id:'job-1',status:'succeeded',real_inference:true,progress:100,phase:'complete',design_name:'Source kurti',design_id:'d1',...jobState}:null;
 const api=vi.fn(async(path:string,method='GET',_body?:any,raw=false)=>{
  calls.push(method+' '+path);
  if(path==='/try-on/status')return status;
  if(path==='/try-on/garments')return [{id:'d1',name:'Source kurti',mode:'original',available:true,source_image_id:'i1',sha256:'a'.repeat(64)}];
  if(path==='/try-on/photos')return [{id:'p1',name:'full-body.jpg',sha256:'b'.repeat(64)}];
  if(path==='/try-on/jobs'&&method==='GET')return job?[job]:[];
  if(path==='/try-on/jobs'&&method==='POST'){job={id:'job-1',status:'queued',progress:0,phase:'queued',real_inference:false,design_name:'Source kurti',design_id:'d1'};return job;}
  if(path==='/try-on/jobs/job-1/start'){job={...job,status:'succeeded',progress:100,phase:'complete',real_inference:true};return {status:'queued'};}
  if(path==='/try-on/jobs/job-1/save'){job={...job,saved:true};return job;}
  if(path==='/try-on/jobs/job-1'&&method==='DELETE'){job=null;return {status:'deleted'};}
  if(raw)return new Blob(['image'],{type:'image/png'});
  throw Error('Unexpected API call '+method+' '+path);
 });
 return {api,calls,getJob:()=>job};
}

const enabled={enabled:true,ready:true,label:'Visualization - not a fitting guarantee',processing:'Local CUDA worker.',
 licensing:'Non-commercial research/evaluation only.',customized_garment:{available:false,reason:'Saved designs do not contain edited garment pixels.'}};

async function loadPair(){
 fireEvent.load(await screen.findByAltText('Selected full-body photograph'));
 fireEvent.load(await screen.findByAltText('Saved original garment'));
}

test('research gate stays visibly disabled until explicitly enabled',async()=>{
 const {api}=setup({...enabled,enabled:false});
 render(<VirtualTryOn api={api} token="token" onAuth={()=>undefined} onOpenDesign={()=>undefined}/>);
 expect(await screen.findByText(/local research is disabled/i)).toBeTruthy();
 expect((screen.getByRole('button',{name:/generate real try-on/i}) as HTMLButtonElement).disabled).toBe(true);
 expect(screen.getByText(/saved designs do not contain edited garment pixels/i)).toBeTruthy();
 expect((screen.getByRole('radio',{name:/customized design/i}) as HTMLInputElement).disabled).toBe(true);
});

test('requires consent and a stated basis before starting real processing',async()=>{
 const {api,calls}=setup(enabled);
 render(<VirtualTryOn api={api} token="token" onAuth={()=>undefined} onOpenDesign={()=>undefined}/>);
 await screen.findByText(/source kurti/i);
 await loadPair();
 const button=screen.getByRole('button',{name:/generate real try-on/i}) as HTMLButtonElement;
 expect(button.disabled).toBe(true);
 fireEvent.change(screen.getByLabelText(/processing basis/i),{target:{value:'Local research with my own photograph.'}});
 expect(button.disabled).toBe(true);
 fireEvent.click(screen.getByRole('checkbox'));
 expect(button.disabled).toBe(false);
 await screen.findByText(/choose a saved garment/i);
 expect(calls).toContain('GET /try-on/status');
});

test('shows real worker progress, verifies the result, then downloads and deletes it',async()=>{
 URL.createObjectURL=vi.fn(()=>'blob:tryon') as any;
 URL.revokeObjectURL=vi.fn() as any;
 vi.spyOn(window,'confirm').mockReturnValue(true);
 vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>undefined);
 const onOpenDesign=vi.fn();
 const {api,calls}=setup(enabled);
 render(<VirtualTryOn api={api} token="token" onAuth={()=>undefined} onOpenDesign={onOpenDesign}/>);
 await screen.findByText(/source kurti/i);
 await loadPair();
 fireEvent.change(screen.getByLabelText(/processing basis/i),{target:{value:'Local research with my own photograph.'}});
 fireEvent.click(screen.getByRole('checkbox'));
 fireEvent.click(screen.getByRole('button',{name:/generate real try-on/i}));
 expect(await screen.findByText(/genuine local inference verified/i)).toBeTruthy();
 expect(calls).toContain('POST /try-on/jobs');
 expect(api).toHaveBeenCalledWith('/try-on/jobs','POST',expect.objectContaining({mode:'original',consent:true,person_sha256:'b'.repeat(64),garment_sha256:'a'.repeat(64)}));
 expect(calls).toContain('POST /try-on/jobs/job-1/start');
 expect(screen.getByText(/generated result/i)).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Save result'}));
 await screen.findByRole('button',{name:'Saved result'});
 fireEvent.click(screen.getByRole('button',{name:/download result/i}));
 expect(calls).toContain('GET /try-on/jobs/job-1/result?download=true');
 fireEvent.click(screen.getByRole('button',{name:/^Delete$/}));
 expect(calls).toContain('DELETE /try-on/jobs/job-1');
 expect(await screen.findByText(/no saved try-ons yet/i)).toBeTruthy();
});

test('reopens a saved genuine result without claiming a new inference',async()=>{
 URL.createObjectURL=vi.fn(()=>'blob:tryon') as any;
 URL.revokeObjectURL=vi.fn() as any;
 const {api}=setup(enabled,{id:'job-1',status:'succeeded',real_inference:true,progress:100});
 render(<VirtualTryOn api={api} token="token" onAuth={()=>undefined} onOpenDesign={()=>undefined}/>);
 expect(await screen.findByText(/genuine local inference verified/i)).toBeTruthy();
 expect(screen.getByText(/generated result/i)).toBeTruthy();
 expect(screen.getByText(/original photograph/i)).toBeTruthy();
});
