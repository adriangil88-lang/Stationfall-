'use strict';
// Character table transcribed from Character Dossier + Identity/Character cards (SF001-SF027) + Launch Manual.
// types: human, robot, data, item.  infl = Influence Limit.  start = Section (or 'off' / 'Outer Space').
// ab = persistent/action abilities ids (always), rv = Reveal Power ids (only once PC).  items = starting Items (Integral flagged with '!').
// bonus: ['friend'|'grudge', points].  Agenda scoring implemented in agendas.js by name.
const C={
 'Astrochimp':{id:1,types:['human'],infl:5,start:'Kitchen',ab:['tunnelRat','loyal'],rv:['zeroBorn'],bonus:['friend',2]},
 'Billionaire':{id:2,types:['human'],infl:3,start:'Suite',ab:['liveStreams','rich'],rv:['hollowPromises'],bonus:['friend',2],greyBribes:3,fletcherStart:'Security Station'},
 'Boarder':{id:3,types:['human'],infl:4,start:'Outer Space',ab:['breach','fugitive'],rv:['missile','extricate'],items:['Gun','Bludgeon','Helmet'],bonus:['friend',1],boarderTokens:1},
 'Botanist':{id:4,types:['human'],infl:5,start:'Hydroponics',ab:['scientist','zeroBorn'],rv:['creatropism'],bonus:['friend',2],fangMoss:'Hydroponics'},
 'Colonel':{id:5,types:['human'],infl:4,start:'Security Station',ab:['officer','paranoid'],rv:['missionFirst'],items:['Gun'],bonus:['friend',2],panicPod:true},
 'Consort':{id:6,types:['robot'],infl:6,start:'Rec Room',ab:['fastTalk','mimicFrameup'],rv:['shapeshiftSwitch'],bonus:['friend',2],doubleBribes:true},
 'Corpsicle':{id:7,types:['human'],infl:5,start:'Cryo Lab',ab:['vengeful','dying'],rv:['lastGasp'],items:['Helmet!'],startsDown:true,bonus:['friend',3]},
 'Counselor':{id:8,types:['human'],infl:6,start:'Therapy Garden',ab:['officer','wormtongue'],rv:['recordedConfessional'],bonus:['friend',2],shredRoom:true},
 'Cyborg':{id:9,types:['human','robot'],infl:4,start:'Cryo Lab',ab:['uncanny','fugitive'],rv:['brutal','selfRepair'],bonus:['grudge',2]},
 'Daredevil':{id:10,types:['human'],infl:5,start:'Locker Room',ab:['pride','adrenaline'],rv:['pointBreak'],bonus:['friend',2],rocketWings:'Physics Lab'},
 'Digital Assistant':{id:11,types:['data'],infl:5,start:'off',ab:['ai','helpful1'],rv:['rootAccess','trojanHorse'],bonus:['friend',2],noIdentityPawn:true},
 'Doctor':{id:12,types:['human'],infl:5,start:'Forward Hub',ab:['scientist','split'],rv:['zipGun','fakeArtifact'],data:['XSecret'],bonus:['friend',2],twoIdentities:true},
 'Drones':{id:13,types:['robot'],infl:0,start:'Physics Lab',ab:['disassemble','remoteControl'],rv:[],items:['Bludgeon!'],noIdentity:true,count:2,starts:['Physics Lab','Outer Space']},
 'Engineer':{id:14,types:['human'],infl:5,start:'Array Control',ab:['officer','juryRig'],rv:['overload'],bonus:['grudge',2]},
 'Exile':{id:15,types:['human'],infl:6,start:'Array Control',ab:['fastTalk','hacker'],rv:['bloodFromAStone','tradecraft'],bonus:['friend',2]},
 'Inspector':{id:16,types:['human'],infl:4,start:'Chem Lab',ab:['investigator','badge'],rv:['offshoreShenanigans'],bonus:['friend',2],doubleBribes:true,shuttle:true},
 'Legal':{id:17,types:['robot'],infl:4,start:'Aft Hub',ab:['processServer','lawyerUp'],rv:['finePrint','hardcopy'],bonus:['grudge',1],ndaPods:true},
 'Maintenance Clones':{id:18,types:['human'],infl:5,start:'Fuel Cells',ab:['zeroBorn','juryRig'],rv:['goGoGo'],bonus:['friend',1],clones:['Fuel Cells','Kitchen','Quarters'],itemLimit:2},
 'Medical':{id:19,types:['robot'],infl:4,start:'Aft Hub',ab:['emergencyResponse','helpful1'],rv:['haywire'],bonus:['grudge',1]},
 'Microbiologist':{id:20,types:['human'],infl:5,start:'Physics Lab',ab:['scientist','loyal'],rv:['infect'],bonus:['friend',2]},
 'Operative':{id:21,types:['human'],infl:5,start:'Suite',ab:['empBurst','officer'],rv:['claymore','nerveGas'],bonus:['grudge',2],traps:3},
 'Security':{id:22,types:['robot'],infl:4,start:'Print Shop',ab:['peacekeeper','armored'],rv:['authorizedForce'],items:['Gun!'],bonus:['grudge',3]},
 'Station Chief':{id:23,types:['human'],infl:5,start:'Therapy Garden',ab:['officer','pride'],rv:['forcefulPresence'],bonus:['grudge',2],medevac:true},
 'Stowaway':{id:24,types:['human'],infl:4,start:'off',ab:['tunnelRat','hacker'],rv:['secretCache'],bonus:['friend',2]},
 'Stranger':{id:25,types:['human'],infl:6,start:'Nanofactory',ab:['uncanny'],rv:['homework','enigma'],bonus:['friend',2]},
 'Telepathic Rat':{id:26,types:['item'],infl:8,start:'Bio Lab',ab:['telepathy','paranoid'],rv:['myPrecious'],bonus:['friend',2],contaminated:true},
 'Troubleshooter':{id:27,types:['human'],infl:6,start:'Print Shop',ab:['tunnelRat','juryRig'],rv:['talkThemThroughIt'],items:['Bludgeon'],bonus:['friend',2],cargoClaw:true},
};
// Extra pieces that are Characters/Items on the board
const EXTRA={ 'Fletcher':{types:['item']}, 'Fang Moss':{types:['item']}, 'Rocket Wings':{types:['item']} };
// Player-count table (2.1.1): characters drawn = ? (chart is an image in the PDF; see data/setup_chart.json — TODO verify)
module.exports={C,EXTRA};
