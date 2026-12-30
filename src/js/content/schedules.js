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

// Only plan descriptions live in Git. The dev server and build fill this
// object from Supabase. Paid courses use separate session-checked requests.
const schedules = {}
