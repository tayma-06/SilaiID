/** Opt-in live integration: actual React forms + actual HTTP + actual local model.
 * jsdom supplies a DOM, not a browser screenshot/native download implementation.
 * There are no mocked model results or mocked API responses in this test.
 */
import {afterEach,expect,test,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {File as NodeFile} from 'node:buffer';
import {resolve} from 'node:path';
import {fetch as realFetch,FormData as NativeFormData} from 'undici';
import App from '../app/page';

afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.restoreAllMocks();sessionStorage.clear()});

test.skipIf(process.env.RUN_REAL_VISION_TESTS!=='1')('real image -> model suggestions -> corrected saved design -> PDF',async()=>{
 const origin=process.env.SILAI_TEST_ORIGIN||'http://127.0.0.1:3000';
 const root=resolve(process.cwd(),'..');
 const baseFetch=(input:any,init?:any)=>realFetch(new URL(String(input),origin),init);
 const health=await realFetch(origin+'/api/v1/health');expect(health.ok).toBe(true);
 const BrowserFormData=globalThis.FormData;
 class TransportFormData extends NativeFormData {
   constructor(form?:HTMLFormElement){
     super();
     if(form)for(const [key,value] of new BrowserFormData(form).entries()){
       if(typeof value!=='string')throw Error('Unexpected file in the auth form');
       this.append(key,value);
     }
   }
 }
 vi.stubGlobal('fetch',baseFetch);vi.stubGlobal('FormData',TransportFormData);vi.stubGlobal('File',NodeFile);
 const pdfs:Promise<Uint8Array>[]=[];
 Object.defineProperty(URL,'createObjectURL',{configurable:true,value:(blob:any)=>{
   if(blob.type==='application/pdf')pdfs.push(blob.arrayBuffer().then((bytes:ArrayBuffer)=>new Uint8Array(bytes)));
   return 'blob:local-test-preview';
 }});
 Object.defineProperty(URL,'revokeObjectURL',{configurable:true,value:()=>{}});
 vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
 const {container,unmount}=render(<App/>);
 fireEvent.click(screen.getByRole('button',{name:'Sign in'}));
 const email=`real-ui-${Date.now()}@example.test`,password='Local-evaluation-only-2026!';
 fireEvent.change(screen.getByLabelText('Your name'),{target:{value:'Real inference verification'}});
 fireEvent.change(screen.getByLabelText('Email'),{target:{value:email}});
 fireEvent.change(screen.getByLabelText('Password'),{target:{value:password}});
 fireEvent.click(screen.getByRole('button',{name:'Create my workspace'}));
 await waitFor(()=>expect(sessionStorage.getItem('silai-token')).toBeTruthy(),{timeout:30000});
 const token=sessionStorage.getItem('silai-token')!;
 const api=async(path:string,method='GET',body?:unknown)=>{
   const r=await realFetch(origin+'/api/v1'+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
   if(!r.ok)throw Error(`${r.status} ${await r.text()}`);return r.json() as Promise<any>;
 };
 const status=await api('/vision/status');expect(status.available).toBe(true);expect(status.external).toBe(false);expect(status.provider).toBe('local-server');
 fireEvent.click(screen.getByRole('button',{name:'My SilaiID'}));
 for(const [field,value] of Object.entries({bust:90,waist:75,hip:100,shoulder:38,sleeve:50,length:105})){
   fireEvent.change(screen.getByRole('spinbutton',{name:new RegExp('^'+field,'i')}),{target:{value:String(value)}});
 }
 fireEvent.click(screen.getByLabelText(/I have checked these measurements/));
 fireEvent.click(screen.getByRole('button',{name:'Save measurement version'}));
 await screen.findByText('A new measurement version has been saved.',{},{timeout:30000});
 fireEvent.change(screen.getByLabelText('Height (cm)'),{target:{value:'165'}});
 fireEvent.click(screen.getByRole('button',{name:'side view'}));
 fireEvent.click(screen.getByRole('button',{name:'Save avatar settings'}));
 await screen.findByText('Avatar settings saved with this measurement snapshot.',{},{timeout:30000});
 const avatar=(await api('/avatars'))[0];
 expect(avatar.height_cm).toBe(165);expect(avatar.measurements.bust).toBe(90);expect(avatar.view).toBe('side');
 fireEvent.click(screen.getByRole('button',{name:'Design Studio'}));
 const file=new NodeFile([await readFile(resolve(root,'data/evaluation/images/commons-08.jpg'))],'permitted-red-kurti.jpg',{type:'image/jpeg'});
 fireEvent.change(container.querySelector('input[type=file]')!,{target:{files:[file]}});
 await screen.findByRole('button',{name:'Analyze garment'},{timeout:30000});
 fireEvent.click(screen.getByRole('button',{name:'Analyze garment'}));
 await screen.findByText('MODEL SUGGESTIONS · NOT YET APPLIED',{},{timeout:300000});
 const predictedNeckline=(screen.getByLabelText('Neckline') as HTMLSelectElement).value;
 const corrected=predictedNeckline==='square'?'boat':'square';
 fireEvent.change(screen.getByLabelText('Neckline'),{target:{value:corrected}});
 fireEvent.click(screen.getByLabelText(/I reviewed these suggestions/));
 fireEvent.click(screen.getByRole('button',{name:'Use reviewed suggestions'}));
 await screen.findByRole('button',{name:'Review my design'},{timeout:30000});
 expect(screen.getByRole('button',{name:corrected==='square'?'Square':'Boat'}).getAttribute('aria-pressed')).toBe('true');
 const designName='REAL UI verification - corrected neckline';
 fireEvent.change(screen.getByLabelText('Design name'),{target:{value:designName}});
 fireEvent.change(screen.getByLabelText('Closure'),{target:{value:'Side zip'}});
 fireEvent.change(screen.getByLabelText('Back construction details'),{target:{value:'Back seam; confirm placement'}});
 fireEvent.change(screen.getByLabelText('Finished bust (cm)'),{target:{value:'98'}});
 fireEvent.click(screen.getByRole('button',{name:'Save draft'}));
 await screen.findByText('Design saved to your collection.',{},{timeout:30000});
 let saved=(await api('/designs')).find((d:any)=>d.name===designName);
 expect(saved.analysis_review_id).toBeTruthy();expect(saved.neckline).toBe(corrected==='square'?'Square':'Boat');
 expect(saved.construction.closure).toBe('Side zip');expect(saved.finished_dimensions.bust).toBe(98);
 // Navigation and a complete React remount must preserve an unsaved edit.
 fireEvent.change(screen.getByLabelText('Closure'),{target:{value:'Side zip, concealed'}});
 fireEvent.click(screen.getByRole('button',{name:'My SilaiID'}));
 fireEvent.click(screen.getByRole('button',{name:'Design Studio'}));
 expect((screen.getByLabelText('Closure') as HTMLTextAreaElement).value).toBe('Side zip, concealed');
 await waitFor(()=>expect(JSON.parse(sessionStorage.getItem('silai-draft:'+token)!).design.construction.closure).toBe('Side zip, concealed'));
 unmount();render(<App/>);
 await waitFor(()=>expect((screen.getByLabelText('Closure') as HTMLTextAreaElement).value).toBe('Side zip, concealed'));
 const job=await api(`/inspirations/${saved.inspiration_id}/analysis`);
 expect(job.status).toBe('succeeded');expect(job.provider).toBe('local-server');expect(job.attributes.neckline).toBe(predictedNeckline);
 fireEvent.click(screen.getByRole('button',{name:'Review my design'}));
 fireEvent.click(screen.getByRole('button',{name:'Confirm design & measurements'}));
 await screen.findByText('Design confirmed. Your tailoring card is ready.',{},{timeout:30000});
 fireEvent.click(screen.getByRole('button',{name:'Download tailoring card'}));
 await waitFor(()=>expect(pdfs.length).toBe(1),{timeout:30000});
 const pdf=await pdfs[0];expect(new TextDecoder().decode(pdf.slice(0,4))).toBe('%PDF');
 saved=(await api('/designs')).find((d:any)=>d.id===saved.id);
 expect(saved.versions[0].neckline).toBe(saved.neckline);expect(saved.versions[0].measurements.bust).toBe(90);
 expect(saved.versions[0].construction.closure).toBe('Side zip, concealed');
 expect(saved.versions[0].finished_dimensions.bust).toBe(98);
 // Real local request creation is safe; no SMS send endpoint is invoked.
 const smsStatus=await api('/sms/status');expect(smsStatus.can_send).toBe(false);
 const sms=within(screen.getByRole('region',{name:'Tailoring SMS request'}));
 fireEvent.change(sms.getByLabelText('Tailor phone number'),{target:{value:'+8801912345678'}});
 fireEvent.click(sms.getByLabelText(/I approve sharing this confirmed/));
 fireEvent.click(sms.getByRole('button',{name:'Create tailoring request (no SMS yet)'}));
 await sms.findByText('SMS: awaiting_approval',{},{timeout:30000});
 expect((sms.getByRole('button',{name:'Send approved Applink SMS'}) as HTMLButtonElement).disabled).toBe(true);
 const tailoringRequest=(await api('/tailoring-requests')).find((r:any)=>r.design_id===saved.id);
 expect(tailoringRequest.status).toBe('awaiting_approval');expect(tailoringRequest.provider_message_id).toBeUndefined();
 await mkdir(resolve(root,'tmp'),{recursive:true});
 await writeFile(resolve(root,'tmp/real-ui-card.pdf'),pdf);
 await writeFile(resolve(root,'tmp/real-ui-evidence.json'),JSON.stringify({test:'Live React/jsdom integration, not visual browser verification',email,design_id:saved.id,
   inspiration_id:saved.inspiration_id,job_id:job.id,model:job.model,provider:job.provider,real_inference:true,
   raw_prediction:job.attributes,corrected_neckline:saved.neckline,review_id:saved.analysis_review_id,confirmed_version:saved.versions[0].version,pdf_bytes:pdf.length,
   tailoring_request:{id:tailoringRequest.id,status:tailoringRequest.status,sms_sent:false}},null,2));
 await api('/session/logout','POST');
},360000);
