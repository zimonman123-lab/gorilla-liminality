// What people tend to say to a gorilla. The listener checks what it heard against these before settling for a near miss.
import { CAST } from './cast.js';
const L = `truce/call a truce/can we have a truce/how about a truce/please don't tag me/don't tag me/don't get me/don't chase me/leave me alone please/not me/spare me
you can't catch me/catch me if you can/come and get me/too slow/tag me/race me/chase me/let me tag you/let me catch you/can i tag you/hold still
show me the way out/take me to the exit/show me the exit/lead the way/lead me out/take me to the way out/show me the way/i'm lost/we're lost/how do i get out/how do i get out of here/how do we get out of here/where is the way out/where's the way out/where is the exit/where's the exit/how do we leave
follow me/come with me/stay with me/let's go/come on/this way/walk with me/come here/come over here/over here/get over here/come back/come closer/come to me
go away/leave me alone/get away from me/back off/back up/move/stay here/stay/stay there/wait/wait here/wait for me/don't move/stop/stop it/freeze/hold on/stand still/stop moving/stop running/sit/sit down
what's your name/what is your name/who are you/what are you called/what do they call you/who's it/who is it/who's it right now/who is it now/are you it/am i it/i'm it/you're it/who got tagged/who is red/who's the tagger/who's infected/who's next/i'm not it
how many are left/how many left/how many people are left/who's left/how many of us are left/where are you/where did you go/i can't see you/i can't find you/where are we/where am i/what is this place/what's this place/why is it so yellow/why is it so empty/why is it empty
tell me a joke/tell us a joke/another joke/do you know any jokes/make me laugh/say something funny/sing a song/sing/sing something/can you sing/sing for me/tell me a story/tell me something/what happened
do a flip/do a backflip/can you do a flip/jump/can you jump/dance/can you dance/wave/show me a trick/do a trick/do something/can you talk
i love you/i like you/give me a hug/let's be friends/can we be friends/are we friends/let's team up/do you want to be friends/you're my best friend/let's work together
are you a bot/are you a robot/are you an a i/are you real/are you a human/are you human/are you a real person/you're a bot/you're a robot/you're an a i/are you a person/are you a player/is this real/are we real/what are you/is this a dream
is there a monster/is there a monster here/is there a monster in here/what's that thing/what is that thing/where is the monster/where's the monster/who's the monster/who is the monster/are you the monster/i'm the monster/did you see the monster/the monster is coming/what does the monster do/is the monster gone/there's a monster behind you/run from the monster/who is flicker/what is flicker/who is floaty/what is floaty/who is the bellhop/what is the bellhop/who is the pit boss/what is the pit boss/who is the keeper/what is the keeper/don't eat me/please don't eat me
i'm scared/this is creepy/this is scary/this place is creepy/this place is scary/i don't like this/i don't like it here/are you scared/it's creepy in here
how do i play/how do i win/how do you climb/how do i climb/how do i jump/how do i move/how does this work/what do i do/what do we do/give me a tip/any tips/help/help me/can you help me/somebody help
what time is it/what day is it/how old are you/when is your birthday/do you like bananas/are you hungry/i'm hungry/do you want a banana/what do you eat
how are you/how are you doing/how's it going/what's up/are you okay/you okay/what are you doing/you are so stupid/you're stupid/you're dumb/you suck/i hate you/you're ugly/you stink/you smell/you're bad at this/shut up/be quiet/stop talking/quiet
sorry/i'm sorry/sorry about that/my bad/thanks/thank you/thank you so much/bye/goodbye/bye bye/see you later/see you/good night/i have to go
good game/good job/nice/nice one/well done/cool/awesome/wow/you're funny/that's funny/that was funny/you're fast/you're good/amazing
hi/hello/hey/hi there/hello there/hey there/good morning/hi everyone/hello everybody/hey you/can you hear me/hello can you hear me
yes/yeah/yep/sure/okay/yes please/of course/no/nope/no way/no thanks/never/why/what/how/when/where/why not/really/what do you mean/what did you say/say that again/six seven`.split(/[/\n]/);
export const HINTS = [...L, ...Object.values(CAST).flatMap(c => [c.said, 'hey ' + c.said, 'follow me ' + c.said].map(s => s.toLowerCase()))];
