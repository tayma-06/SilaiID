// Component tests use mocked landmarks and canvas; they do not claim live camera or model inference.
import {afterEach,expect,test,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import BeautyStudio from '../app/components/BeautyStudio';
import {detectFace} from '../app/lib/faceLandmarker';
import {DEFAULT_EFFECTS,drawMakeup,estimateComplexion,landmarkRegions,productGuide} from '../app/lib/makeup';
import sample from '../app/lib/samplePortrait.json';

test('lipstick follows the sample mouth and eyeshadow stays above both eyes',()=>{
 const regions=landmarkRegions(sample.map(([x,y])=>({x,y})),1000,1000);
 for(const point of [...regions.lips,...regions.mouth]){
   expect(point.x).toBeGreaterThan(410);
   expect(point.x).toBeLessThan(615);
   expect(point.y).toBeGreaterThan(570);
   expect(point.y).toBeLessThan(655);
 }
 for(const lid of Object.values(regions.eyeshadow)){
   expect(Math.max(...lid.map(point=>point.y))).toBeLessThan(420);
 }
});

function facePoints(): {x:number;y:number;z:number}[] {
 return Array.from({length:478},(_,index)=>({x:0.12+(index%50)/500,y:0.1+Math.floor(index/50)/100,z:0}));
}
vi.mock('../app/lib/faceLandmarker',()=>({detectFace:vi.fn(async()=>facePoints()),resetFaceLandmarker:vi.fn()}));

function context(){
 const calls={clearRect:vi.fn(),drawImage:vi.fn(),save:vi.fn(),restore:vi.fn(),beginPath:vi.fn(),moveTo:vi.fn(),lineTo:vi.fn(),closePath:vi.fn(),fill:vi.fn(),ellipse:vi.fn(),stroke:vi.fn(),createRadialGradient:vi.fn(()=>({addColorStop:vi.fn()}))};
 return Object.assign(calls,{globalAlpha:1,globalCompositeOperation:'source-over',fillStyle:'',strokeStyle:'',filter:'',lineWidth:1,lineCap:'butt',lineJoin:'miter'});
}

// Only the 2D overload is used here, including when Three.js adds WebGPU types.
const canvas2D: {getContext(type: '2d'): CanvasRenderingContext2D | null} = HTMLCanvasElement.prototype;

const originalCreate=URL.createObjectURL;
const originalRevoke=URL.revokeObjectURL;
afterEach(()=>{
 cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();
 URL.createObjectURL=originalCreate;URL.revokeObjectURL=originalRevoke;
});

test('makeup renderer paints only with sufficient landmarks and an enabled effect',()=>{
 const ctx=context();
 const effects={...DEFAULT_EFFECTS,lipstick:{enabled:true,shade:'#9b4943',intensity:0.8,finish:'gloss' as const}};
 drawMakeup(ctx as unknown as CanvasRenderingContext2D,{} as CanvasImageSource,facePoints(),effects,400,500,true);
 expect(ctx.drawImage).toHaveBeenCalledTimes(1);
 expect(ctx.fill).toHaveBeenCalled();
 const filled=ctx.fill.mock.calls.length;
 drawMakeup(ctx as unknown as CanvasRenderingContext2D,{} as CanvasImageSource,facePoints(),effects,400,500,false);
 expect(ctx.fill).toHaveBeenCalledTimes(filled);
 drawMakeup(ctx as unknown as CanvasRenderingContext2D,{} as CanvasImageSource,facePoints().slice(0,10),effects,400,500,true);
 expect(ctx.fill).toHaveBeenCalledTimes(filled);
});

test('product guidance follows the selected category and finish',()=>{
 expect(productGuide('lipstick','gloss').finish).toBe('Gloss');
 expect(productGuide('contour','matte').finish).toBe('Matte');
 expect(productGuide('blush','satin').tool).toContain('brush');
 expect(productGuide('lipstick','gloss').lookFor).toContain('lip gloss');
});

test('complexion estimate reads skin pixels, classifies undertone and boosts deeper tones',()=>{
 const ctxFor=(pixel:[number,number,number,number])=>({
  getImageData:vi.fn(()=>({data:new Uint8ClampedArray(Array.from({length:25},()=>pixel).flat())})),
 } as unknown as CanvasRenderingContext2D);
 const points=facePoints();
 expect(estimateComplexion(ctxFor([180,110,100,255]),points,400,500)?.undertone).toBe('warm');
 expect(estimateComplexion(ctxFor([150,140,160,255]),points,400,500)?.undertone).toBe('cool');
 expect(estimateComplexion(ctxFor([150,140,80,255]),points,400,500)?.undertone).toBe('olive');
 const deep=estimateComplexion(ctxFor([90,55,40,255]),points,400,500)!;
 const light=estimateComplexion(ctxFor([230,190,170,255]),points,400,500)!;
 expect(deep.boost).toBeGreaterThan(light.boost);
});

test('eyeliner, highlighter and contour use landmark paths and blended gradients',()=>{
 const ctx=context();
 const effects={...DEFAULT_EFFECTS,
  eyeliner:{enabled:true,shade:'#2e211f',intensity:0.7,finish:'matte' as const},
  highlighter:{enabled:true,shade:'#f2e3cf',intensity:0.5,finish:'gloss' as const},
  contour:{enabled:true,shade:'#8a6b5a',intensity:0.4,finish:'matte' as const}};
 drawMakeup(ctx as unknown as CanvasRenderingContext2D,{} as CanvasImageSource,facePoints(),effects,400,500,true);
 expect(ctx.stroke).toHaveBeenCalled();
 expect(ctx.createRadialGradient).toHaveBeenCalled();
 expect(ctx.fill).toHaveBeenCalled();
});

test('beauty studio uploads a selfie, detects landmarks, toggles before/after and saves a private look',async()=>{
 const ctx=context();
 vi.spyOn(canvas2D,'getContext').mockImplementation(()=>ctx as unknown as CanvasRenderingContext2D);
 vi.spyOn(HTMLCanvasElement.prototype,'toDataURL').mockReturnValue('data:image/png;base64,YWJj');
 URL.createObjectURL=vi.fn(()=>'blob:beauty') as any;
 URL.revokeObjectURL=vi.fn() as any;
 vi.stubGlobal('Image',class{onload:any;onerror:any;naturalWidth=600;naturalHeight=800;set src(_value:string){setTimeout(()=>this.onload?.(),0)}});
 let looks:any[]=[];
 const api=vi.fn(async(path:string,method='GET',body?:any,raw=false)=>{
  if(path==='/beauty/looks'&&method==='GET')return looks;
  if(path==='/beauty/photos'&&method==='POST')return {id:'photo-1',name:'selfie'};
  if(path==='/beauty/photos/photo-1/image'&&raw)return new Blob(['image'],{type:'image/jpeg'});
  if(path==='/beauty/looks'&&method==='POST'){
   const saved={...body,id:'look-1',created:new Date().toISOString()};looks=[saved];return saved;
  }
  if(path==='/beauty/looks/look-1/image'&&raw)return new Blob(['preview'],{type:'image/png'});
  if(method==='DELETE')return {};
  throw Error('Unexpected API call '+method+' '+path);
 });
 const {container}=render(<BeautyStudio api={api} token="test-token" onAuth={vi.fn()}/>);
 expect((screen.getByRole('button',{name:/Save beauty look/}) as HTMLButtonElement).disabled).toBe(true);
 const input=container.querySelector('input[type="file"]') as HTMLInputElement;
 fireEvent.change(input,{target:{files:[new File(['selfie'],'selfie.jpg',{type:'image/jpeg'})]}});
 await screen.findByText(/478 facial landmarks detected on this device/);
 expect(detectFace).toHaveBeenCalledTimes(1);
 fireEvent.click(screen.getByRole('button',{name:'Lipstick shade Rosewood'}));
 expect((screen.getByLabelText('Lipstick intensity') as HTMLInputElement).value).toBe('80');
 fireEvent.click(screen.getByRole('button',{name:/Before/}));
 const beforeFills=ctx.fill.mock.calls.length;
 fireEvent.click(screen.getByRole('button',{name:'After'}));
 expect(ctx.fill.mock.calls.length).toBeGreaterThan(beforeFills);
 fireEvent.change(screen.getByPlaceholderText('e.g. Eid evening'),{target:{value:'Eid evening'}});
 fireEvent.click(screen.getByRole('button',{name:/Save beauty look/}));
 await screen.findByText('Eid evening');
 const savedCall=api.mock.calls.find(([path,method])=>path==='/beauty/looks'&&method==='POST');
 expect(savedCall?.[2]).toMatchObject({name:'Eid evening',photo_id:'photo-1',consent:true,preview_base64:'data:image/png;base64,YWJj'});
 expect(savedCall?.[2].landmarks).toHaveLength(478);
 fireEvent.click(screen.getByRole('button',{name:'Delete Eid evening'}));
 await screen.findByText(/No saved looks yet/);
 expect(api.mock.calls.some(([path,method])=>path==='/beauty/looks/look-1'&&method==='DELETE')).toBe(true);
});

test('beauty studio explains when no face is found and offers retry',async()=>{
 vi.spyOn(canvas2D,'getContext').mockImplementation(()=>context() as unknown as CanvasRenderingContext2D);
 vi.mocked(detectFace).mockResolvedValueOnce([]);
 URL.createObjectURL=vi.fn(()=>'blob:beauty') as any;
 vi.stubGlobal('Image',class{onload:any;onerror:any;naturalWidth=600;naturalHeight=800;set src(_value:string){setTimeout(()=>this.onload?.(),0)}});
 const api=vi.fn(async(path:string,method='GET',_body?:any,raw=false)=>{
  if(path==='/beauty/looks')return [];
  if(path==='/beauty/photos'&&method==='POST')return {id:'photo-2'};
  if(path==='/beauty/photos/photo-2/image'&&raw)return new Blob(['image'],{type:'image/jpeg'});
  return {};
 });
 const {container}=render(<BeautyStudio api={api} token="test-token" onAuth={vi.fn()}/>);
 const input=container.querySelector('input[type="file"]') as HTMLInputElement;
 fireEvent.change(input,{target:{files:[new File(['selfie'],'selfie.jpg',{type:'image/jpeg'})]}});
 await screen.findByText(/No face was detected/);
 expect(screen.getByRole('button',{name:'Try another photo'})).toBeTruthy();
});
