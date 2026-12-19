import {afterEach,expect,test,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import PersonalColorStudio from '../app/components/PersonalColorStudio';
import {SHADES} from '../app/lib/makeup';
import {FAMILIES,PALETTES,SUBTYPES,comparisonPair,drawDrape,paletteUndertone,suggestedShades} from '../app/lib/personalColor';
import {detectFace} from '../app/lib/faceLandmarker';

function facePoints(): {x:number;y:number;z:number}[] {
 return Array.from({length:478},(_,index)=>({x:0.12+(index%50)/500,y:0.1+Math.floor(index/50)/100,z:0}));
}
vi.mock('../app/lib/faceLandmarker',()=>({detectFace:vi.fn(async()=>facePoints())}));

function context(){
 const calls={clearRect:vi.fn(),drawImage:vi.fn(),fillRect:vi.fn(),save:vi.fn(),restore:vi.fn(),
  beginPath:vi.fn(),moveTo:vi.fn(),lineTo:vi.fn(),bezierCurveTo:vi.fn(),closePath:vi.fn(),
  clip:vi.fn(),createLinearGradient:()=>({addColorStop:vi.fn()})};
 return Object.assign(calls,{globalAlpha:1,fillStyle:''});
}

const originalCreate=URL.createObjectURL;
const originalRevoke=URL.revokeObjectURL;
afterEach(()=>{
 cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();
 URL.createObjectURL=originalCreate;URL.revokeObjectURL=originalRevoke;
});

test('twelve documented palettes contain valid colors and real makeup suggestions',()=>{
 expect(SUBTYPES).toHaveLength(12);
 expect(FAMILIES).toHaveLength(4);
 for(const subtype of SUBTYPES){
  const palette=PALETTES[subtype];
  expect(palette.colors).toHaveLength(12);
  expect(FAMILIES).toContain(palette.family);
  expect(palette.sourceUrl).toMatch(/^https:\/\//);
  expect(palette.colors.every(color=>/^#[0-9a-fA-F]{6}$/.test(color.hex))).toBe(true);
 }
 for(const category of ['lipstick','blush','eyeshadow'] as const){
  const suggestions=suggestedShades('Warm Autumn',category);
  expect(suggestions).toHaveLength(4);
  expect(suggestions.every(suggestion=>SHADES[category].some(shade=>shade.hex===suggestion.hex))).toBe(true);
 }
 expect(comparisonPair('warm-cool').label).toMatch(/Warmer/);
 expect(paletteUndertone('Warm Autumn')).toBe('warm');
 expect(paletteUndertone('Cool Winter')).toBe('cool');
 expect(paletteUndertone('Soft Summer')).toBe('neutral');
});

test('drape renderer preserves the face and draws a second color only in comparison mode',()=>{
 const ctx=context();
 const image={} as CanvasImageSource;
 drawDrape(ctx as unknown as CanvasRenderingContext2D,image,600,800,'#F4B43A','#6495ED',facePoints(),false,false);
 const plainFills=ctx.fillRect.mock.calls.length;
 expect(ctx.drawImage).toHaveBeenCalledTimes(1);
 expect(plainFills).toBe(1);
 ctx.fillRect.mockClear();
 drawDrape(ctx as unknown as CanvasRenderingContext2D,image,600,800,'#F4B43A','#6495ED',facePoints(),true,true);
 expect(ctx.drawImage).toHaveBeenCalledTimes(3);
 expect(ctx.clip).toHaveBeenCalledTimes(2);
 expect(ctx.fillRect.mock.calls.length).toBeGreaterThan(plainFills);
});

test('personal color studio compares palettes, saves preferences and exposes them to other studios',async()=>{
 const ctx=context();
 const canvas2D: {getContext(type: '2d'): CanvasRenderingContext2D | null} = HTMLCanvasElement.prototype;
 vi.spyOn(canvas2D,'getContext').mockImplementation(()=>ctx as unknown as CanvasRenderingContext2D);
 URL.createObjectURL=vi.fn(()=>'blob:color') as any;
 URL.revokeObjectURL=vi.fn() as any;
 vi.stubGlobal('Image',class{onload:any;onerror:any;naturalWidth=600;naturalHeight=800;set src(_value:string){setTimeout(()=>this.onload?.(),0)}});
 let saved:any=null;
 const api=vi.fn(async(path:string,method='GET',body?:any,raw=false)=>{
  if(path==='/color/profile'&&method==='GET')return saved;
  if(path==='/beauty/photos'&&method==='GET')return [{id:'photo-0',name:'Spring selfie'}];
  if(path==='/beauty/photos/photo-0/image'&&raw)return new Blob(['image'],{type:'image/jpeg'});
  if(path==='/color/profile'&&method==='PUT'){saved={...body,id:'preference-1',updated:new Date().toISOString()};return saved;}
  if(path==='/color/profile'&&method==='DELETE'){saved=null;return {};}
  throw Error('Unexpected API call '+method+' '+path);
 });
 const onTryBeauty=vi.fn(),onUsePalette=vi.fn();
 const {container}=render(<PersonalColorStudio api={api as any} token="test-token" onAuth={vi.fn()} onTryBeauty={onTryBeauty} onUsePalette={onUsePalette}/>);
 expect((screen.getByRole('button',{name:/Save preferences/}) as HTMLButtonElement).disabled).toBe(false);
 fireEvent.click(await screen.findByRole('button',{name:'Use saved selfie Spring selfie'}));
 await screen.findByText(/478 landmarks detected/);
 fireEvent.click(screen.getByRole('checkbox',{name:'Compare two palettes'}));
 fireEvent.click(screen.getByRole('button',{name:'Comparison color Soft rose'}));
 fireEvent.click(within(screen.getByRole('group',{name:'Color family'})).getByRole('button',{name:'Autumn'}));
 const subtypes=within(screen.getByRole('group',{name:'Seasonal subtype'}));
 fireEvent.click(subtypes.getByRole('button',{name:'Warm Autumn'}));
 await screen.findByText('Warm · Soft');
 fireEvent.click(screen.getByRole('checkbox',{name:/I understand these are styling frameworks/}));
 fireEvent.click(screen.getByRole('button',{name:'warm-cool Golden yellow'}));
 fireEvent.click(screen.getByRole('button',{name:/Save preferences/}));
 await screen.findByText(/Preferred palette: Warm Autumn/);
 const savedCall=api.mock.calls.find(([path,method])=>path==='/color/profile'&&method==='PUT');
 expect(savedCall?.[2]).toMatchObject({subtype:'Warm Autumn',family:'Autumn',source:'comparison',acknowledgement:true});
 expect(savedCall?.[2].colors).toHaveLength(12);
 expect(savedCall?.[2].favorites.length).toBeGreaterThan(0);
 fireEvent.click(screen.getByRole('button',{name:/Try these colors in Beauty Studio/}));
 await vi.waitFor(()=>expect(onTryBeauty).toHaveBeenCalledWith(expect.objectContaining({subtype:'Warm Autumn'})));
 fireEvent.click(screen.getByRole('button',{name:/Use my color palette in Design Studio/}));
 await vi.waitFor(()=>expect(onUsePalette).toHaveBeenCalledWith(expect.objectContaining({subtype:'Warm Autumn'})));
 fireEvent.click(screen.getByRole('button',{name:/Delete preferences/}));
 await vi.waitFor(()=>expect(api.mock.calls.some(([path,method])=>path==='/color/profile'&&method==='DELETE')).toBe(true));
 expect(container.querySelector('.color-canvas')).toBeTruthy();
});
