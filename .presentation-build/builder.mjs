import fs from 'node:fs/promises';
import path from 'node:path';
import { Presentation, PresentationFile } from 'file:///C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1215-218-0_26.1215.218.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs';
const work = 'C:/Users/rocky/OneDrive/Documents/GitHub/shahmeer-job-portal';
const assets = path.join(work, 'presentation-assets');
const out = path.join(work, '.presentation-build');
const p = Presentation.create({slideSize:{width:1280,height:720}});
const imageData = {};
for (const file of ['home.jpg','jobs.jpg','job-detail.jpg','login.jpg','candidate.jpg','admin.jpg']) { const b = await fs.readFile(path.join(assets,file)); imageData[file] = b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength); }
const ink='#1B2A25', green='#215C49', muted='#687A6E', pale='#F6F8F5';
function text(slide, value, left, top, width, height, size, color=ink, bold=false, name='Text') {
 const s=slide.shapes.add({name,geometry:'textbox',position:{left,top,width,height},fill:'none',line:{style:'solid',fill:'none',width:0}});
 s.text=value; s.text.style={fontFamily:'Arial',fontSize:`${size}pt`,color,bold}; return s;
}
function rectangle(slide,left,top,width,height,fill,line='#E0E8E0'){
 return slide.shapes.add({geometry:'rect',position:{left,top,width,height},fill,line:{style:'solid',fill:line,width:1}});
}
function image(slide,file,pos,fit='contain'){slide.images.add({blob:imageData[file],contentType:'image/jpeg',fit,position:pos,alt:`Goodwork ${file.replace('.jpg','')} screenshot`});}
const cover=p.slides.add(); cover.background.fill=pale;
rectangle(cover,630,142,620,440,'#FFFFFF','#DCE8DD');
image(cover,'home.jpg',{left:636,top:148,width:608,height:428},'contain');
text(cover,'goodwork.',70,72,490,52,24,green,true,'Brand');
text(cover,'Find work that\nworks for you',70,195,515,195,44,ink,true,'Title');
text(cover,'A product tour of the Goodwork job portal',72,435,480,80,19,muted,false,'Subtitle');
text(cover,'PRODUCT OVERVIEW   /   2026',72,632,480,28,10,green,true,'Footer');
const slides=[
 {file:'jobs.jpg', title:'Find the right opportunities', intro:'Search jobs by title or keyword, then narrow the results by location.', points:['Filter by category and job type','Choose remote, hybrid or on-site roles','Save promising opportunities']},
 {file:'job-detail.jpg', title:'Explore a job in detail', intro:'Each listing brings the role and its key details together.', points:['Review the description and requirements','See the salary and workplace','Apply with a résumé link']},
 {file:'login.jpg', title:'Create an account and sign in', intro:'Candidates can register and return using their email or username.', points:['Secure sign-in for candidates and admins','Passwords are stored as hashes','Account access is role-based']},
 {file:'candidate.jpg', title:'A personal space for candidates', intro:'The candidate dashboard keeps job-search activity in one place.', points:['Track submitted applications','Return to saved jobs','Add profile and résumé URLs']},
 {file:'admin.jpg', title:'Manage hiring from one dashboard', intro:'Administrators can publish roles and review candidates.', points:['Create, edit and close job listings','Review applications and update status','See open roles and candidate activity']}
];
for (let i=0;i<slides.length;i++) {
 const d=slides[i], slide=p.slides.add(); slide.background.fill='#FFFFFF';
 text(slide,'goodwork.',58,38,200,38,17,green,true,'Brand');
 text(slide,d.title,58,92,1150,72,30,ink,true,'Title');
 text(slide,d.intro.replace(/\.$/, ''),58,181,335,112,17,muted,false,'Subtitle');
 let y=330;
 for (const item of d.points) { rectangle(slide,60,y+6,7,7,green,green); text(slide,item,82,y,305,57,15,ink,false,'Detail'); y+=71; }
 rectangle(slide,427,177,795,495,'#F3F6F2','#E0E8E0');
 image(slide,d.file,{left:433,top:183,width:783,height:483});
 if (d.file === 'jobs.jpg') rectangle(slide,1088,382,112,15,'#F7F8F5','#F7F8F5');
 text(slide,String(i+2).padStart(2,'0'),58,670,80,20,10,'#95A499',true,'Page number');
}
await fs.mkdir(out,{recursive:true});
for(let i=0;i<p.slides.items.length;i++){const b=await p.export({slide:p.slides.items[i],format:'png',scale:1});await fs.writeFile(path.join(out,`slide-${i+1}.png`),new Uint8Array(await b.arrayBuffer()));}
await (await PresentationFile.exportPptx(p)).save(path.join(out,'candidate.pptx'));
console.log('Created six-slide draft.');
