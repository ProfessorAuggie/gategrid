// Historical timetable data removed.
const courses=[]
const blocks=[]
const rounds=[]
const dayMs=86400000
// Use a fixed non-leap reference year for month/day arithmetic only.
const templateYear=2001
const offset=md=>(Date.UTC(templateYear,Math.floor(md/100)-1,md%100)-Date.UTC(templateYear,1,7))/dayMs
const duration=offset(1231)+1
const template=Array.from({length:duration},()=>[])
function schedule(from,to,task,minutes=0){
 const size=offset(to)-offset(from)+1
 for(let n=0;n<size;n++){
  const portion=Math.floor(minutes/size)+Number(n<minutes%size)
  template[offset(from)+n].push({...task,minutes:portion,part:n+1,size})
 }
}
blocks.forEach((rows,c)=>rows.forEach(([a,b=a,title,minutes,j,subject=courses[c][1]])=>{
 schedule(a,b,{c,title:title||'Review full notes',type:title?'Study':'Revision',subject,j},minutes)
}))
rounds.forEach((rows,r)=>rows.forEach(([date,c,n,end=date])=>{
 schedule(date,end,{c,title:(n<0?'Test ':'Revision ')+Math.abs(n)+' · Round '+(r+1),type:n<0?'Test':'Revision',subject:courses[c][1]})
}))

const plans={
 revision:{
  name:'1 Month · Revision',duration:'1 Month',label:'Revision',months:1,days:31,hours:8,load:'8–9 hrs/day',
  about:'Revise key topics, take daily mocks and review mistakes.',
  audience:'You’ve covered the syllabus once and want exam practice.'
 },
 intensive:{
  name:'3 Months · Intensive',duration:'3 Months',label:'Intensive',months:3,days:92,hours:7,load:'7 hrs/day',
  about:'Study core topics, solve past papers and take weekly tests.',
  audience:'You know the basics and can commit to longer study days.'
 },
 structured:{
  name:'6 Months · Balanced',duration:'6 Months',label:'Balanced',months:6,days:184,hours:5,load:'5 hrs/day',
  about:'Build strong fundamentals with regular practice and revision.',
  audience:'You want time for concepts, practice and two revision rounds.'
 },
 annual:{
  name:'1 Year · Comprehensive',duration:'1 Year',label:'Comprehensive',months:12,days:365,hours:4,load:'3–4 hrs/day',
  about:'Cover the full syllabus with three rounds of revision.',
  audience:'You’re starting out and want monthly goals and three revision rounds.'
 },
 original:{
  name:'1 Year · Curated Plan',duration:'1 Year',label:'Curated',months:12,days:328,hours:4,load:'4 hrs/day',
  about:'Follow Vaibhav Kushwaha’s topic-by-topic timetable with nine rounds of revision and tests.',
  audience:'You want Vaibhav Kushwaha’s specific topic order and spaced revision rounds.'
 }
}
const reviewSubjects={
 'Maths':[0],'Discrete maths':[0],'Data structures':[3],'Digital logic':[1],
 'Algorithms, COA':[4,2],'Operating systems':[7],'TOC, compiler':[5,6],
 'Data structures, algorithms':[3,4],'OS, COA':[7,2],'DBMS, TOC':[8,5]
}
// Repeat a lesson across a long block, or cover adjacent lessons together in a short block.
function lessonSlice(codes,index,size){
 const refs=codes?codes.split(' '):[]
 const start=Math.floor(index*refs.length/size)
 return refs.slice(start,Math.max(start+1,Math.floor((index+1)*refs.length/size)))
}
function buildDays(plan){
 const result=[]
 for(const [size,focus,assessment,codes] of schedules[plan].rows){
  for(let k=0;k<size;k++){
   const n=result.length, tasks=[]
   result.push(tasks)
   const add=(id,title,type,minutes=0,extra={})=>tasks.push({id:n+'-'+id,title,type,minutes,group:n===plans[plan].days-1?'Final day':focus.split(' + ')[0],...extra})
   if(n===plans[plan].days-1){
    add('notes','Read short notes and the error log only','Revision')
    add('id','Check admit card and ID','Revision')
    add('sleep','Sleep early','Revision')
    continue
   }
   const weekly=(k+1)%7===0
   const mock=focus.includes('full mock')||focus.startsWith('Full mock')||assessment==='Daily full mock'||
    (assessment==='1 full mock a week'&&weekly)||
    (assessment.includes('2 full mocks')&&(k===0||k===Math.floor(size/2)))
   const sectional=assessment==='2 sectionals'?k===3||k===6:
    /^(Maths test|Sectional)$/.test(assessment)?k===size-1:
    /^(Topic tests|Sectional tests)/.test(assessment)&&weekly
   const revision=plan==='revision'
   const links=lessonSlice(codes,k,size)
   const [study,practice,review]=({revision:[120,0,0],intensive:[210,150,60],structured:[150,90,60],annual:[120,60,30]})[plan]
   const finalWeek=n>=plans[plan].days-6
   const refs=links.map(code=>[Number(code[0]),Number(code[1])])
   const chapter=refs.map(([i,j])=>subjects[i][j+2].split('|')[0]).join(' + ')
   const all=focus.includes('all subjects')
   const subject=all&&size>1?Math.floor(k*11/size):refs[0]?.[0]
   if(!focus.startsWith('Full mock')){
    const startOfLesson=k===0||links[0]!==lessonSlice(codes,k-1,size)[0]
    const activity=startOfLesson?'Learn':(k===size-1||links[0]!==lessonSlice(codes,k+1,size)[0])?'Self-test':'Practise'
    const title=revision?focus.split(' + ')[0]:chapter?activity+' · '+chapter:all&&subject!==undefined?subjects[subject][0]+' · short notes':focus
    const minutes=finalWeek?0:revision?120:mock?60:study
    add('learn',title,revision||!codes?'Revision':'Study',minutes,{refs,subject})
    if(codes||focus.includes('PYQ')){
     add('pyq','Solve previous-year questions on today’s topics','Study',revision||mock?0:practice,{papers:true})
     if(codes)add('sheet','Update your one-page subject notes','Revision')
    }
   }
   if(mock){
    add('mock','Full mock','Test',180,{papers:true})
    add('analysis','Review wrong and guessed answers, log errors and revisit weak topics','Revision',150)
   }
   if(sectional)add('test',assessment==='Maths test'?'Maths test':'Sectional test','Test',0,{subject,papers:true})
   if(!mock&&!revision&&!finalWeek){
    const prior=reviewSubjects[assessment]
    add('review',prior?'Revise '+assessment:'Recall earlier topics and review mistakes','Revision',plan==='intensive'&&n%2===0?review-30:review,{subject:prior?.[k%prior.length]})
   }
   if(!finalWeek){
    if(n%2===0)add('apt','General Aptitude practice','Study',30,{subject:10,refs:[[10,(n/2)%4]]})
    else if(revision)add('formula','Formula recall','Revision',30)
   }
  }
 }
 return result
}
function makePlan(draft) {
 return draft.version===2 ? personalizedPlan(draft) : legacyPlan(draft)
}
// Existing browser saves keep their original dates and task IDs until edited.
function legacyPlan({plan='original',start,week,finish,exam,mode='start'}){
 const dates=[],length=plans[plan].days,original=plan==='original'
 const back=mode==='exam'
 const anchor=back?Date.parse(exam)-(original?38:1)*dayMs:Date.parse(start)
 const limit=!back&&finish?Date.parse(finish):Infinity
 if(!week.some(n=>Number.isInteger(n)&&n>=0&&n<7)||!Number.isFinite(anchor))return new Map()
 for(let d=anchor;d<=limit&&dates.length<length;d+=(back?-1:1)*dayMs){
  // Exam eve always has its own light checklist, even if it is a rest day.
  if((back&&!original&&d===anchor)||week.includes(new Date(d).getUTCDay()))dates.push(d)
 }
 if(back)dates.reverse()
 if(!dates.length)return new Map()
 const days=new Map(dates.map(d=>[d,[]]))
 const source=original?template:buildDays(plan)
 source.forEach((tasks,n)=>{
  // Keep the last day free of combined study sessions.
  const slot=original?Math.floor(n*dates.length/length):Math.floor(n*(dates.length-1)/(length-1))
  const date=dates[slot]
  const weekend=[0,6].includes(new Date(date).getUTCDay())
  for(const [k,task] of tasks.entries()){
   if(original){
    days.get(date).push({...task,id:n+'-'+k})
    continue
   }
   // Allocate weekend practice within the annual plan's six-hour target.
   const extra=plan==='annual'&&weekend&&task.id.endsWith('-pyq')&&task.minutes
     ?Math.max(0,360-tasks.reduce((sum,t)=>sum+t.minutes,0)):0
   days.get(date).push({...task,minutes:task.minutes+extra})
  }
 })
 if(!original){
  dates.forEach((d,i)=>{
   if(i===dates.length-1)return
   const weekday=new Date(d).getUTCDay()
   const nextSunday=d+((7-weekday)%7)*dayMs
   if(dates[i+1]>nextSunday){
    days.get(d).push({id:'weekly-'+i,title:'Reread the weekly error log',type:'Revision',group:'Weekly review',minutes:0})
   }
  })
 }
 return days
}
