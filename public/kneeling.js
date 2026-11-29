(function(root){
'use strict';
const situations=[
 ['Anxiety & worry','When tomorrow feels heavy',['Philippians',4,6,7]],
 ['Grief & loss','When you miss someone',['Psalms',34,18,18]],
 ['Fear','When you need courage',['Isaiah',41,10,10]],
 ['Loneliness','When you feel alone',['Deuteronomy',31,8,8]],
 ['Exhaustion','When you need rest',['Matthew',11,28,30]],
 ['Waiting','When the answer takes time',['Psalms',27,14,14]],
 ['Financial pressure','When provision is uncertain',['Matthew',6,31,34]],
 ['Forgiveness','When you need a new beginning',['1 John',1,9,9]],
 ['Guidance','When you face a decision',['Proverbs',3,5,6]],
 ['Illness','When your strength is low',['Psalms',46,1,1]],
 ['Discouragement','When hope feels far away',['Isaiah',40,29,31]],
 ['Gratitude','When you want to give thanks',['Psalms',103,1,5]],
 ['Conflict','When you long for peace',['Romans',12,18,21]],
 ['A new beginning','When you are starting again',['Lamentations',3,22,24]],
 ['Temptation','When you need a way through',['1 Corinthians',10,13,13]],
 ['Hope','When you need to look ahead',['Romans',15,13,13]]
];
function selectedDate(readings,now=new Date()) {
 const today=new Date(now.getTime()+10800000).toISOString().slice(0,10);
 return readings.some(r=>r.date===today)?today:today<readings[0].date?readings[0].date:readings[readings.length-1].date;
}
function timeLabel(e){return e?.time?e.time+' · Kampala time':'';}
const api={situations,selectedDate,timeLabel};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.KneelingHearts=api;
})(typeof window==='undefined'?globalThis:window);
