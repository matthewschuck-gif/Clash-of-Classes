/**
 * Clash of Classes -- Apps Script backend
 * File 71: the Trait Arcade card bank (69_TraitArcade.gs plays them). 30 cards per trait game:
 * 10 at each level of the EMS proficiency scale, built from the Mountaineer Mindset look-fors
 * (mountaineer-mindset 00_Config.gs TRAITS_, the 26-27 choice boards):
 *   R  Recognizing   name the look-for, or sort a clear example
 *   U  Understanding explain why: which reason, which look-for, which explanation fits
 *   A  Applying      a new situation, some of them tricky: pick the move that shows the trait
 * One line per card:  LEVEL | Look-For | Prompt | Answer | Why
 *   Answer, three kinds:
 *     a number   = the right bin in a sort game (Own It: 0 Own It, 1 Excuse, 2 Blame;
 *                  Firewall: 0 Block, 1 Flag, 2 Check, 3 Allow)
 *     a~b~c      = the right choice FIRST, then the wrong ones (the game shuffles them)
 *     blank      = "which look-for is this?": the choices are this trait's look-fors
 *   A card whose Why starts with "!" is a tricky one (the ! is not shown).
 * Edit cards on the Trait Cards tab (menu: Copy the Trait Arcade cards to the sheet): untick Show to
 * hide one, change any wording, or add rows with a new Id. The tab wins over this file.
 */

const TRAIT_CARDS_RAW_ = {
  ownit: `
R|Responsibility|"I broke the vase. I'll use my allowance to replace it."|0|Owning it names what you did and fixes it.
R|Responsibility|"I didn't finish the lab because the instructions were confusing."|1|An excuse explains it away instead of owning it.
R|Responsibility|"We lost because Jordan kept dropping the ball."|2|Blame points at someone else.
R|Consistency|"I said I'd bring the poster board, so I picked it up last night."|0|Following through on your word is owning it.
R|Responsibility|"It's not my fault I was late. The bus is always slow."|2|Pointing at the bus is blame.
R|Responsibility|"I was going to study, but there was a lot going on this week."|1|"A lot going on" explains it away.
R|Principles|"I got extra change by mistake, so I gave it back to the cashier."|0|Doing right when it isn't your fault is owning it.
R|Responsibility|"Everyone else was talking too, so why am I the one in trouble?"|2|Pointing at everyone else is blame.
R|Responsibility|"I forgot my homework, but I'll turn it in tomorrow before first bell."|0|Admitting it and making a plan is owning it.
R|Responsibility|"My phone died, so I couldn't text you back about the project."|1|Even if it's true, it's an excuse when there's no plan to fix it.
U|Consistency|You promised your team you'd finish the slides. You stay up to finish them.||Consistency means your actions match your words.
U|Principles|You find a phone on the bus and turn it in to the office, even though nobody saw you pick it up.||Principles means doing right even when no one is looking.
U|Responsibility|You tell the teacher, "That mistake was mine. Can I redo it?"||Responsibility means owning your actions and the results.
U|Principles|A friend sends you the answers to tonight's quiz. You delete it without looking.||Principles: you act ethically even if no one would know.
U|Consistency|You say you'll stop interrupting, and for the whole week you wait your turn.||Consistency: your words and actions line up over time.
U|Responsibility|Your group's score drops because you missed a deadline. You tell the group and offer to fix it.||Responsibility: owning the results of your actions.
U|Consistency|You told your coach you'd be at practice. You go even though your friends are hanging out.||Consistency is following through.
U|Principles|The sub doesn't take attendance. You still stay in class the whole period.||Principles: right even when unwatched.
U|Responsibility|You knock over someone's tray by accident and help them clean it up and get a new one.||Responsibility includes fixing the results, even accidents.
U|Consistency|You tell your little brother you'll help with his reading every night, and you actually do.||Consistency: keeping your word, night after night.
A|Responsibility|You told a friend's secret by accident. What's the integrity move?|Tell them it was you, apologize, and ask how to make it right~Hope they never find out who told~Say someone else probably told too|Owning it, even when it's awkward, builds trust back.
A|Principles|The answer key is left open on the teacher's desk while they step out. What do you do?|Don't look, and let the teacher know it's out~Take a quick peek since it's their mistake~Tell your friends so it's fair for everyone|!It's their mistake, but your choice. Principles hold when no one is looking.
A|Responsibility|Your group project gets a C. You know you did the least work. What do you say?|"I didn't pull my weight. Next time I'll take a bigger part."~"The topic was boring, so it's hard to care."~"Our group just didn't work well together."|!"Our group" sounds fair but hides your part. Owning it names it.
A|Consistency|You promised to help a friend study Friday, then get invited to a party. What's the integrity move?|Keep your promise, or talk to your friend first and find a new time together~Go to the party and text that something came up~Go to the party since your friend will understand|!Changing plans can be OK, but only honestly and together.
A|Principles|Your friend asks you to say they were with you so they won't get in trouble. What do you do?|Say no kindly, and don't lie for them~Say yes, since friends cover for friends~Say you don't remember|!Loyalty never means lying. "I don't remember" is still a lie.
A|Responsibility|You scratched a car in the parking lot with your bike. No one saw. What's the move?|Find the owner or leave a note with a way to reach you~Ride away fast~Wait to see if anyone noticed first|Owning results means acting even when no one saw.
A|Consistency|You said you'd quit making fun of a classmate, but your friends start up again. What do you do?|Stick to what you said and don't join in~Join in a little so you fit in~Laugh but don't say anything|!Laughing along is still joining in. Consistency means your actions match your words.
A|Responsibility|You get a detention you didn't totally deserve. You did talk, but less than others. What's the integrity move?|Own your part, serve it, and talk to the teacher calmly later~Argue that others were worse~Skip it since it isn't fair|!You can disagree and still own your part.
A|Principles|An online quiz lets you open a new tab during the test. The teacher said no other tabs. What do you do?|Keep to the rule, even though nobody would know~Look up just one answer~Use it since the site allows it|!"The site allows it" isn't the rule your teacher set.
A|Responsibility|You borrowed a book and spilled juice on it. The owner hasn't asked for it back. What's the move?|Tell them now and offer to replace it~Return it later and hope they don't look~Keep it until they forget|Owning it early is easier on everyone, and on you.
`,
  notyet: `
R|Persistence|You keep working on a hard math problem for 20 minutes instead of quitting.||Persistence: sustained effort on hard things over time.
R|Feedback|You ask your teacher, "What should I fix to make this better?"||Feedback: seeking it out and using it to improve.
R|Mindset|You sign up for the advanced class because it looks challenging.||Mindset: open to and embracing challenges.
R|Awareness|You know you got better at free throws because you practiced every day.||Awareness: learning comes from effort and practice.
R|Persistence|You failed your first try at the skateboard trick, so you keep practicing all week.||Persistence: you keep going over time.
R|Mindset|Instead of "I can't do this," you say "I can't do this YET."||Mindset: seeing challenges as a chance to grow.
R|Feedback|You read every comment your teacher left on your essay and revise it.||Feedback: using it to improve.
R|Awareness|You realize your reading got faster because you read 20 minutes every night.||Awareness: effort and practice build ability.
R|Mindset|You pick the hardest level of the puzzle on purpose.||Mindset: embracing challenge.
R|Feedback|After the game, you ask your coach what you should work on.||Feedback: asking for it to grow.
U|Awareness|Why does practicing spelling words for 10 minutes a day help more than cramming the night before?|Your brain builds and keeps skills through steady practice over time~Cramming is against the rules~Spelling is easier at night|Awareness: learning is built and kept through continual practice.
U|Mindset|What does it mean to say "I can't do this YET"?|Your ability can grow with effort, so you're not there yet~You'll never be able to do it~Someone else should do it for you|The word "yet" shows growth: abilities develop over time.
U|Feedback|Why is it smart to ask for feedback BEFORE the final draft is due?|You can use it to improve while there's still time~So the teacher grades it easier~So you don't have to finish it|Feedback helps most when you can still use it.
U|Persistence|Your friend says, "If I'm not good at it right away, I must not be smart." What's wrong with that?|Most skills take time and effort, so struggling is part of learning~Nothing, being smart means it's easy~They should only do easy things|Persistence: struggle is part of learning.
U|Mindset|Why might a mistake be useful?|It shows you what to learn next~It means you should quit~It proves the work was too hard|Mistakes are information for growth.
U|Feedback|Your teacher writes "Explain your thinking more." What's the growth-mindset way to read that?|It's a clue for exactly how to improve next time~The teacher doesn't like you~You're bad at writing|Feedback is a map to getting better.
U|Awareness|You were bad at typing in September and good in December. What changed?|You practiced, and practice built the skill~You got a new keyboard~You were always good, just unlucky|Awareness: ability grows through effort.
U|Persistence|Why do athletes repeat the same drill over and over?|Steady effort over time makes skills stronger and more automatic~Coaches run out of ideas~It's punishment|Persistence: sustained effort over time.
U|Mindset|Why would someone choose a harder book even if it takes longer?|Challenges stretch your brain and help you grow~Harder books always have better pictures~To impress people|Mindset: embracing challenges.
U|Feedback|What's the difference between feedback and criticism meant to hurt?|Feedback is specific and helps you improve~They're the same thing~Feedback is always nice|Good feedback is a tool, even when it stings.
A|Persistence|You got a 58 on the science test. What's the growth-mindset move?|Look at what you missed, ask about it, and make a study plan~Decide you're just not a science person~Stop studying since it didn't help|Persistence plus feedback turns a low score into a starting point.
A|Feedback|Your art teacher says your drawing's proportions are off. You worked hard on it. What do you do?|Ask how to fix the proportions and try again~Say they just don't get your style~Throw the drawing away|!Hard work plus feedback beats hard work alone.
A|Mindset|You can join the easy group or the challenge group for the project. What shows a growth mindset?|Try the challenge group and ask for help when you need it~Pick easy so you get an A for sure~Pick whatever your friends pick|!Grades matter, but choosing growth when you can is the growth mindset.
A|Awareness|You beat your old mile time. Your friend says, "You're just naturally fast." What's the best response?|"Thanks! I've been running three times a week."~"Yeah, I was born fast."~"I guess I got lucky."|!Taking credit for practice shows awareness of how you grew.
A|Persistence|You've tried the coding challenge 4 times and it still has a bug. What now?|Take a short break, then test one small part at a time~Give up, coding isn't for you~Copy someone else's code|Persistence can mean changing strategy, not just trying harder.
A|Feedback|A classmate gives you rough but correct feedback on your speech. What's the move?|Thank them and use the useful parts~Give them rough feedback back~Ignore it because of how they said it|!Feedback can be useful even when it's delivered badly.
A|Mindset|You're the best in class at math. A new unit makes you feel stuck for the first time. What do you think?|"This is how learning feels. I'll work at it."~"Maybe I was never good at math."~"This unit doesn't matter."|!Even strong students need a growth mindset. Being stuck is part of learning.
A|Persistence|Your goal is to make the basketball team. You got cut this year. What's the best plan?|Ask the coach what to work on and practice it all year~Never try out again~Switch sports right away so it doesn't happen again|Persistence plus feedback turns "cut" into "not yet."
A|Awareness|You want to learn guitar. Which plan shows you understand how learning works?|Practice 15 minutes every day~Practice 3 hours once a month~Watch videos but never play|Small, steady practice builds skills that last.
A|Feedback|You get your graded essay back. What do you do first?|Read the comments and pick one thing to improve~Look at the grade and put it away~Compare grades with friends|The comments are where the growth is.
`,
  switchback: `
R|Gathering Information|Before choosing a phone plan, you look up prices, coverage, and reviews.||Gathering Information: collect what you need first.
R|Analyzing Information|You check whether a website is reliable before using it for your report.||Analyzing Information: is it accurate and relevant?
R|Identifying Solutions|Your team lists five possible ways to raise money for the trip.||Identifying Solutions: consider many possibilities.
R|Taking Action|After deciding, you book the room and send the invite.||Taking Action: make the decision and do it.
R|Reflecting|After the bake sale, your group talks about what worked and what to change.||Reflecting: look at the outcome and adjust.
R|Gathering Information|You survey 30 students to find out why the library is empty at lunch.||Gathering Information: data and perspectives.
R|Analyzing Information|You notice two sources disagree, so you check which one has evidence.||Analyzing: weighing accuracy.
R|Identifying Solutions|Before picking a science-fair topic, you brainstorm ten ideas.||Identifying Solutions: many options first.
R|Reflecting|Your experiment failed, so you write down what you'd change next time.||Reflecting: learn from the outcome, success or failure.
R|Taking Action|You choose the best plan and gather the supplies to start building.||Taking Action: use resources to act on a solution.
U|Gathering Information|Why should you gather information before solving a problem?|So your solution fits the real problem, not a guess~So it takes longer~So you can blame the data later|Good decisions start with good information.
U|Analyzing Information|A post says "9 out of 10 kids hate homework" but has no source. Why be careful?|You can't tell if it's accurate or who was asked~Numbers are always true~It's too short|Analyzing means checking accuracy and relevance.
U|Identifying Solutions|Why list several solutions instead of going with your first idea?|Comparing options helps you pick the best one~The first idea is always wrong~It makes the problem bigger|Considering options leads to sounder judgments.
U|Reflecting|Why reflect even when something worked?|You learn what made it work so you can do it again~You don't need to if it worked~To find someone to blame|Reflecting on success matters too.
U|Taking Action|Your group has a great plan but never starts. What's missing?|Taking action: deciding and using resources to begin~More brainstorming~A longer meeting|Plans only matter when you act on them.
U|Analyzing Information|Why compare the information you gathered?|To find what's accurate and what actually matters to the problem~To make the list longer~To pick the most exciting fact|Analysis turns information into conclusions.
U|Gathering Information|Why ask people with different views about a school problem?|Different perspectives show parts of the problem you might miss~To start an argument~So the answer is a tie|Perspectives deepen understanding.
U|Reflecting|Your fundraiser made less than you hoped. What's the point of reflecting now?|To figure out adjustments that would improve it next time~To feel bad about it~To prove it was someone's fault|Reflecting: interpret the outcome and adjust.
U|Identifying Solutions|What makes a judgment "sound"?|It's based on evidence and comparing possible choices~It's the one that's fastest~It's what the loudest person wants|Sound judgment weighs possibilities.
U|Taking Action|Why use "available resources" when taking action?|Using what you already have makes the plan realistic~Resources aren't important~So you can spend more money|Action works best with the resources at hand.
A|Gathering Information|The cafeteria line is too long. What should your team do FIRST?|Time the line for a few days and see when it backs up~Add a second line right away~Ask one friend what they think|!Asking one friend is gathering a little. Real data comes first.
A|Analyzing Information|Two websites give different dates for the same event. What do you do?|Check a third, trusted source and look for evidence~Use whichever came up first~Average the two dates|Analyzing means testing accuracy.
A|Identifying Solutions|Your team's poster idea won't fit the space. What's the best next step?|List a few new layouts and compare them~Keep the same plan and squeeze it~Quit the poster|Several possibilities lead to a sound choice.
A|Taking Action|You've compared three fundraiser ideas and the car wash wins. What now?|Pick a date, ask for supplies, and assign jobs~Keep comparing more ideas~Wait for someone else to start|!More ideas can feel productive, but now it's time to act.
A|Reflecting|Your science project worked, but took twice as long as planned. What's a good reflection?|What slowed us down, and how can we plan time better?~It worked, so nothing to think about~We should never do projects again|Reflecting on success improves the next one.
A|Analyzing Information|A classmate says, "Everyone thinks the dress code is unfair." What do you ask?|"How do you know? Who did you ask?"~"You're right, everyone does."~"I don't care."|!Checking claims is analysis, even when you agree.
A|Gathering Information|You want to start a club, but you're not sure anyone will join. First move?|Ask students if they'd be interested, and when they're free~Make T-shirts~Pick a meeting day and hope|Gather information before investing.
A|Identifying Solutions|Your locker keeps jamming. Which is the best problem-solving move?|Think of a few fixes, like asking the custodian or switching lockers, and pick one~Kick it every day~Stop using a locker|Consider possibilities, then decide.
A|Taking Action|You decided to study 20 minutes a day for the test. It's day 1. What do you do?|Set a timer and start today~Make a fancier plan first~Wait until the weekend|!Planning more can be stalling. Act on the plan.
A|Reflecting|Your class's recycling idea failed: bins were full of trash. Best reflection?|Look at why it happened and try clearer signs or new bin spots~Say recycling doesn't work~Blame the students who used it wrong|Reflecting means adjusting, not quitting or blaming.
`,
  remix: `
R|Original Ideas|You invent a brand-new game for gym class that mixes tag and trivia.||Original Ideas: imagining something new.
R|Techniques|You sketch, make a mind map, and ask a friend for feedback on your idea.||Techniques: different ways to imagine and get feedback.
R|Iteration|After testing your paper airplane, you change the wings and test again.||Iteration: use feedback, improve, repeat.
R|Implementation|You realize your design needs to cost under $20, so you change the materials.||Implementation: working within real limits.
R|Original Ideas|Instead of a normal book report, you make a podcast episode as the main character.||Original Ideas: a unique perspective.
R|Techniques|You use sticky notes to brainstorm 20 ideas in 5 minutes.||Techniques: brainstorming strategies.
R|Iteration|Your story's ending confused readers, so you rewrite it.||Iteration: design is an ongoing process.
R|Implementation|Your mural plan is too big for the wall, so you scale it down.||Implementation: adapting to the situation.
R|Iteration|Version 1 of your app was slow, so you made version 2 faster.||Iteration: improving through versions.
R|Techniques|You build a quick cardboard model before making the real thing.||Techniques: visualizing with a prototype.
U|Iteration|Why is a first draft rarely the final draft?|Feedback and testing show ways to improve it~First drafts are always bad~Teachers make you rewrite for no reason|Effective design is ongoing and adaptive.
U|Original Ideas|What makes an idea "original"?|It brings a new angle or combines things in a new way~It's the first one you thought of~It's the most expensive|Original ideas imagine new possibilities.
U|Implementation|Why think about limits like time, money, and space?|So your idea can actually become real~Limits stop all creativity~So you can skip the hard parts|Moving from idea to action means knowing the limits.
U|Techniques|Why use more than one brainstorming technique?|Different techniques uncover different ideas~One is always enough~It makes the meeting longer|Variety of techniques, variety of ideas.
U|Iteration|Your robot fell over in testing. Why is that useful?|It shows what to change in the next version~It means robots are a bad idea~It proves the test was unfair|Failure in testing is feedback for iteration.
U|Original Ideas|Why might "What if...?" questions help creativity?|They push you to imagine new possibilities~They waste time~They only work in science|Imagining new opportunities starts with "what if."
U|Techniques|Why get feedback BEFORE you build the final version?|It's cheaper and faster to change an idea early~Feedback only matters at the end~So others do the work|Early feedback saves time.
U|Implementation|A great idea needs 3 weeks, but you have 1. What does implementation thinking say?|Adapt the idea to fit the time you have~Give up the idea~Ignore the deadline|Understand situational limits.
U|Original Ideas|Why can mixing two ideas create something new?|Combining ideas can create possibilities neither had alone~Two ideas are just confusing~It's copying|Remixing is a path to originality.
U|Iteration|What does "ongoing and adaptive" mean in design?|You keep testing and changing based on what you learn~You never finish anything~You copy what's popular|Design keeps improving.
A|Original Ideas|Your class must design a way to keep hallways litter-free. Which idea adds the most original twist?|A trash-can basketball hoop with a squad scoreboard~A bigger trash can~A rule that says no littering|A new angle makes people want to join in.
A|Iteration|Your poster got feedback: "Hard to read from far away." What's the best next step?|Make the text bigger, then check it again from across the room~Keep it, since you like it~Start a totally different poster|Iterate on the feedback, then test again.
A|Implementation|Your dream lunch-club idea needs a room every day, but rooms are only free Tuesdays. What now?|Start it on Tuesdays and grow from there~Cancel the club~Meet in the hallway without asking|Fit the idea to real limits.
A|Techniques|Your group is stuck with zero ideas. Which technique helps most?|Everyone sketches 3 wild ideas silently for 3 minutes, then shares~Wait for inspiration~Let the loudest person decide|Structured brainstorming gets ideas flowing.
A|Original Ideas|Everyone is making a slideshow for the project. How can you stand out and still meet the goal?|Make a short video interview as an expert on the topic~Make the same slideshow with more slides~Skip the project|!Original doesn't mean ignoring the goal. It's a fresh way to meet it.
A|Iteration|Your game prototype is fun but too easy. Best move?|Add one challenge, playtest it, and adjust~Make it 10 times harder all at once~Stop working on it|!Small changes plus testing beat one giant change.
A|Implementation|Your science-fair volcano needs supplies that cost $40. Your budget is $10. What do you do?|Find cheaper materials that still show the reaction~Ask to skip the fair~Buy them and hope someone pays you back|Creativity works within limits.
A|Techniques|You want feedback on your story but you're nervous. Which technique works best?|Ask a friend two specific questions about it~Never show anyone~Post it and read every comment|Specific feedback questions feel safer and help more.
A|Original Ideas|For a "design a better backpack" challenge, which idea is most original?|A strap that turns into a seat for long bus-stop waits~A blue backpack~A backpack with one more pocket|!One more pocket is an improvement, but the seat is a new possibility.
A|Iteration|Test users say your app's buttons are confusing. What do you do?|Redesign the buttons and test with users again~Tell users to try harder~Add more buttons|Feedback, change, test again.
`,
  ropeteam: `
R|Collaboration|Your group plans the project together and decides who does what.||Collaboration: planning and deciding together.
R|Dynamics|Jo is great at drawing, so the team asks Jo to design the poster.||Dynamics: using each person's skills.
R|Compromise|You wanted red, she wanted blue. You agree on a red-and-blue design.||Compromise: valuing others' ideas.
R|Accountability|You told your team you'd finish the research by Friday, and you did.||Accountability: owning your part of the team's work.
R|Dynamics|The quiet student is great at details, so they become the fact-checker.||Dynamics: the right job for each person.
R|Collaboration|Your team sets one common goal before starting.||Collaboration: a common goal.
R|Compromise|You use a teammate's idea for the intro, even though yours was different.||Compromise: incorporating others' ideas.
R|Accountability|Your team checks in each day so everyone knows who's on track.||Accountability: mutual expectations.
R|Collaboration|Instead of dividing and disappearing, your team meets to connect the pieces.||Collaboration: interdependent work.
R|Accountability|You trust your teammate to finish their slide and don't redo it.||Accountability: trust in team members.
U|Collaboration|Why is a group project different from four people doing solo projects?|Teammates depend on each other to reach one goal~It isn't different~Only one person does the work|Collaboration is interdependent.
U|Dynamics|Why give jobs based on strengths?|The team moves faster and better when people do what they're good at~So nobody has to learn anything~To keep people happy|Dynamics: use each person's skills to help the team.
U|Compromise|Why is compromise not the same as losing?|The final idea gets better by using everyone's strengths~It is losing~It means nobody gets anything|Compromise values others' ideas and expertise.
U|Accountability|Why does a team need agreed-upon responsibilities?|So everyone knows what to count on each other for~So someone can be blamed~So the leader does less|Mutual accountability needs clear agreements.
U|Dynamics|Your team has two leaders and no one doing research. What's the problem?|The team isn't using each person's skills where they're needed~Two leaders is always best~Research doesn't matter|Dynamics: the right mix of roles.
U|Compromise|Why listen to a teammate's idea you don't like at first?|Their perspective may solve something your idea doesn't~To be polite only~So they'll listen next time|Compromise means valuing perspectives.
U|Collaboration|Why make decisions as a group instead of one person deciding?|Shared decisions get buy-in and better ideas~It's faster~It's a rule|Collaboration is shared decision-making.
U|Accountability|What does "mutual accountability" mean?|Everyone is responsible to each other, not just to the teacher~Only the leader is responsible~Nobody is responsible|We hold each other up.
U|Dynamics|Why might a team ask the shy member what they think?|Every person's skills and ideas help the team progress~To embarrass them~Shy people are always right|Dynamics includes everyone.
U|Compromise|What's a sign your team compromised well?|The final work includes ideas from several teammates~One person's idea won~Everyone is upset|Good compromise blends ideas.
A|Dynamics|Maya and Jo both want to lead the poster. Sam hasn't said anything. Best team move?|Maya plans, Jo builds, and ask Sam what part they want~Flip a coin for leader~You do it yourself so it's done right|!A coin flip is fair, but it doesn't use anyone's skills.
A|Accountability|A teammate hasn't done their part and it's due tomorrow. What do you do?|Check in kindly, ask what's in the way, and help plan the rest~Do their part and say nothing~Tell the teacher without talking to them first|!Doing it for them feels helpful, but mutual accountability means talking first.
A|Compromise|Your team is split 2-2 on the project topic. What's the best move?|Look for a topic that combines the best of both~Vote again until someone gives up~Let the teacher pick|Compromise blends ideas.
A|Collaboration|Your team divided the work, but the parts don't connect. What now?|Meet to plan how the pieces fit into one goal~Turn it in as is~Redo everything yourself|Collaboration is interdependent planning.
A|Dynamics|You're great at speaking, but your team assigned you the spreadsheet. What's the best move?|Offer to present, and ask who'd rather do the spreadsheet~Do a bad job so they switch~Complain to the teacher|Speak up about strengths respectfully.
A|Accountability|You promised to bring the supplies but forgot. The team is waiting. What's the move?|Own it, tell them now, and fix it fast, like borrowing from the class~Say your parent forgot~Hope no one notices|Accountability means owning your part.
A|Compromise|A teammate's idea is better than yours. What shows teamwork?|Say so and build on their idea~Keep pushing yours anyway~Stay quiet and stop helping|!It can sting, but backing the best idea helps the team.
A|Collaboration|One teammate does everything and won't let others help. What do you suggest?|Plan together who does what so everyone has a real part~Let them, since it gets done~Quit the group|Collaboration is shared.
A|Dynamics|A new student joins your team mid-project. What's the best move?|Ask what they're good at and give them a real role~Give them nothing so they don't mess up~Give them the hardest part|Dynamics: use every member's skills.
A|Accountability|Your team agreed on a deadline, and you'll miss it by a day. What do you do?|Tell the team early and share how you'll catch up~Say nothing and turn it in late~Blame the homework load|Early honesty keeps trust.
`,
  signal: `
R|Active Listening|You nod, make eye contact, and repeat back what your friend said.||Active Listening: showing you're processing.
R|Meaningful Inquiry|You ask, "What do you mean by that?" to understand better.||Meaningful Inquiry: clarifying questions.
R|Audience|You explain the game more simply to your little cousin than to your friends.||Audience: adjusting for who's listening.
R|Clear Purpose|You start your speech with, "Today I'll convince you we need longer lunch."||Clear Purpose: knowing why you're communicating.
R|Active Listening|You put your phone down when your friend talks about their bad day.||Active Listening: full attention.
R|Meaningful Inquiry|You ask the teacher, "Can you give an example?"||Meaningful Inquiry: asking to understand more.
R|Audience|You use formal language in an email to the principal.||Audience: matching the reader.
R|Clear Purpose|Your poster has one big message instead of ten small ones.||Clear Purpose: one goal, clearly.
R|Active Listening|You say, "That sounds really frustrating," when a classmate is upset.||Active Listening: acknowledging feelings.
R|Meaningful Inquiry|Before answering, you ask, "Do you want advice or just someone to listen?"||Meaningful Inquiry: clarify before responding.
U|Active Listening|Why repeat back what someone said?|It shows you understood and lets them correct you~It wastes time~It's just polite|Active listening makes meaning together.
U|Audience|Why would you explain something differently to a 2nd grader?|They have different background knowledge than you do~Little kids aren't smart~You should never explain things|Audience shapes strategy.
U|Clear Purpose|Why decide your purpose before you write a message?|Knowing if you're informing or persuading shapes what you say~Purpose doesn't matter~Longer is always better|Clear purpose drives language and format.
U|Meaningful Inquiry|Why ask a clarifying question instead of guessing?|You get the real meaning and avoid misunderstandings~It makes you look smart~Guessing is faster|Inquiry builds understanding.
U|Active Listening|Your friend is upset. Why acknowledge their feelings before giving advice?|They feel heard and are more ready to listen~Feelings don't matter~Advice always comes first|Acknowledging feelings is part of listening.
U|Audience|Why text a friend differently than you email a teacher?|Different audiences expect different language~There's no difference~Teachers don't read emails|Awareness of audience.
U|Clear Purpose|A flyer has tiny text, five topics, and no date. What's wrong?|The purpose and key info aren't clear~Not enough colors~It needs more topics|Clear purpose plus the right format.
U|Meaningful Inquiry|What makes a question "meaningful"?|It helps you understand the problem or person better~It's very long~It's about you|Inquiry aims at understanding.
U|Active Listening|Why is interrupting a listening problem?|You stop processing their message to plan your own~It's only rude~It isn't a problem|Listening means engaging with their message.
U|Clear Purpose|Why choose a video instead of an essay for some messages?|The format should fit the purpose and audience~Videos are always better~Essays are banned|Format matters for purpose.
A|Active Listening|Riley texts: "idk, everyone already has a group for the project 🙁" Best reply?|"That sounds rough. Want to join ours? We need a designer."~"Just pick any group lol"~"Why didn't you ask sooner?"|Acknowledge the feeling, then help.
A|Meaningful Inquiry|Your teacher says, "Make your project more meaningful." You're confused. What do you say?|"Can you show me an example of what meaningful looks like?"~"OK," then guess~Nothing, and turn it in as is|A clarifying question beats guessing.
A|Audience|You're presenting a science fair project to 2nd graders. Best opening?|"Have you ever wondered why ice floats? Let's find out!"~"My hypothesis concerns density coefficients."~Read your report word for word|Match your audience's background.
A|Clear Purpose|You want the school to add a recycling bin. Which message works best?|"We throw away 200 bottles a day. One bin by the cafeteria could fix that."~"Recycling is cool."~A long list of every environmental fact you know|!More facts aren't always better. One clear point persuades.
A|Active Listening|A friend says their parents are getting divorced. What's the best first response?|"That's a lot. I'm here if you want to talk."~"My parents fight too."~"At least you get two birthdays!"|!Relating to your own story can shift the focus away from them.
A|Meaningful Inquiry|In a group argument, two people say opposite things about the plan. What do you ask?|"What part of the plan worries each of you?"~"Who's right?"~"Can we just vote?"|Inquiry finds what's really going on.
A|Audience|You need to ask the principal for a club room. Best message?|"Good morning, Mr. Lee. Could we use Room 12 on Tuesdays for a coding club?"~"yo can we get a room"~A message with lots of emojis|Formal audience, formal message.
A|Clear Purpose|Your squad's hype video is 6 minutes long, and people stop watching. Fix?|Cut it to the best 45 seconds with one clear message~Add more music~Make it 10 minutes|Purpose and format work together.
A|Active Listening|A teammate says, "Fine, whatever," but looks upset. What's the move?|"You seem bothered. Did I miss something you wanted to say?"~Take "fine" as a yes and move on~Tell them to cheer up|!Listening includes what people don't say out loud.
A|Meaningful Inquiry|A new student says your school is "weird." Best response?|"What's different from your old school?"~"No, YOU'RE weird."~Ignore it|Ask to understand their perspective.
`,
  fuel: `
R|Self-Awareness|You notice you learn best when you can draw your notes.||Self-Awareness: knowing your preferences and strengths.
R|Emotional Regulation|When you get angry, you take three deep breaths before answering.||Emotional Regulation: a strategy for the moment.
R|Physical Health & Safety|You choose water and fruit instead of soda before the game.||Physical Health: healthy choices.
R|Goal Setting & Management|You set a goal to read 4 books this month and track it on a chart.||Goal Setting: plan, act, monitor.
R|Self-Awareness|You know you get distracted with music on, so you study in quiet.||Self-Awareness: knowing what helps you.
R|Emotional Regulation|You feel nervous before the test, so you use positive self-talk.||Emotional Regulation: choosing a strategy.
R|Physical Health & Safety|You wear a helmet when you ride your bike.||Safety: a safe choice.
R|Goal Setting & Management|Halfway through the month, you check your progress and adjust your plan.||Goal Management: monitor and adjust.
R|Physical Health & Safety|You put your phone away an hour before bed to sleep better.||Health: sleep affects learning.
R|Self-Awareness|You realize you're great at helping others, and want to get better at speaking up.||Self-Awareness: strengths and growth areas.
U|Emotional Regulation|Why match the size of your response to the size of the problem?|A small problem doesn't need a huge reaction~Big reactions get problems solved faster~Feelings should be hidden|Size of emotion vs. size of response.
U|Physical Health & Safety|Why does sleep matter for school?|Sleep helps your brain focus and remember~It doesn't matter~Only athletes need sleep|Sleep is part of physical health and learning.
U|Goal Setting & Management|Why check your progress on a goal before the deadline?|So you can adjust your plan while there's time~To feel bad~Checking is cheating|Monitor progress and make adjustments.
U|Self-Awareness|Why is knowing your strengths useful?|You can use them on purpose and pick good challenges~So you can brag~It isn't useful|Reflection guides choices.
U|Emotional Regulation|Why name your emotion ("I'm frustrated") before acting?|Naming it helps you choose a better response~It makes the emotion worse~You never should|Labeling emotions supports regulation.
U|Physical Health & Safety|Why does breakfast affect your morning?|Food fuels your energy and focus~It only matters for adults~It makes you sleepy|Nutrition affects learning.
U|Goal Setting & Management|Why share your goal with someone?|They can support you and help you stay on track~So they do it for you~So you can't change it|Sharing progress builds support.
U|Self-Awareness|Why reflect on what stresses you?|You can plan for it and pick strategies ahead of time~So you can avoid everything~It's not useful|Self-awareness supports growth.
U|Emotional Regulation|Why might a short walk help when you're upset?|It gives your body and brain time to calm before you respond~It's running away~It makes you angrier|A strategy to respond appropriately.
U|Physical Health & Safety|What makes a choice "unsafe"?|It risks harm to you or others~It's new~It's boring|Evaluate safe and unsafe choices.
A|Emotional Regulation|It's 11:30 PM, you have a test tomorrow, and your group chat is blowing up. Best move?|Mute the chat, do a quick review, and go to sleep~Drink an energy drink and study till 2~Stay in the chat so you don't miss out|!Studying more feels responsible, but sleep helps memory more.
A|Physical Health & Safety|A friend dares you to jump off the shed roof for a video. What do you do?|Say no and suggest a safer challenge~Do it once so they stop asking~Film them doing it instead|Safe choices for you and others.
A|Goal Setting & Management|Your goal was 30 minutes of exercise a day, but you've missed 3 days. What now?|Adjust the plan, like 15 minutes daily, and keep going~Quit the goal~Do 2 hours tomorrow to catch up|!Making up all at once can backfire. Adjust and keep going.
A|Self-Awareness|You have a choice of after-school clubs. How should you decide?|Think about what you enjoy and what you want to get better at~Join whatever your friends join~Join the most popular one|Choices based on reflection.
A|Emotional Regulation|You lose a close game and want to throw your controller. What's the best strategy?|Set it down, step away for a minute, then decide what's next~Throw it, since it's yours~Blame your teammate in chat|Pick a strategy that fits the moment.
A|Physical Health & Safety|Someone online you don't know asks to meet up. What do you do?|Don't go, and tell a trusted adult~Go but bring a friend~Ask them for a photo first|!Bringing a friend still isn't safe. Tell a trusted adult.
A|Goal Setting & Management|You want to raise your math grade from a C to a B. Which plan is best?|Do 10 practice problems nightly and check in with the teacher weekly~Hope it goes up~Study all night before the final|Action plan plus monitoring.
A|Self-Awareness|You keep feeling drained after hours of scrolling. What's a self-aware move?|Notice the pattern and set a time limit~Scroll more to relax~Ignore it|Reflect, then choose.
A|Emotional Regulation|A classmate says something rude about your outfit. Best response?|Stay calm, say "Not cool," and walk away~Yell back louder~Cry and leave class|Respond appropriately in the moment.
A|Physical Health & Safety|You feel sick but have a big game tonight. What's the healthy choice?|Tell your coach and parent, and rest if you need to~Play anyway and tell no one~Take random pills from a friend|Evaluate the impact on your health.
`,
  storm: `
R|Perseverance|You lose the first round but bounce back and win the next.||Perseverance: rebound from setbacks.
R|Dedication|You practice your instrument every day for the concert, even when it's hard.||Dedication: consistent work toward a goal.
R|Reflection|After a bad game, you watch the video to see what to improve.||Reflection: use challenges to improve.
R|Perseverance|Your project gets deleted, so you take a breath and start rebuilding.||Perseverance: responding positively to the unexpected.
R|Dedication|You keep studying for the spelling bee every night for a month.||Dedication: courage and determination over time.
R|Reflection|You write down what went wrong on the test so you can avoid it next time.||Reflection: learning from challenges.
R|Perseverance|You got cut from the play, so you join the stage crew to stay involved.||Perseverance: rebound and adapt.
R|Dedication|You keep running even when you're tired at the end of the mile.||Dedication: determination.
R|Reflection|You ask your coach what to work on after the loss.||Reflection: feedback as an opportunity.
R|Perseverance|You fall during the skating show, get up, and finish strong.||Perseverance: get back up.
U|Perseverance|Why is bouncing back from a setback important?|Setbacks happen to everyone, and rebounding is how you reach goals~It isn't, just avoid setbacks~So no one sees you fail|Perseverance means rebounding.
U|Dedication|What's the difference between dedication and a single big effort?|Dedication is steady work over a long time~They're the same~Dedication is only for adults|Consistently working toward goals.
U|Reflection|Why think about a challenge after it's over?|It turns the experience into lessons for next time~To feel bad again~It's not useful|Reflection uses challenges for improvement.
U|Perseverance|Why does "responding positively" matter after a surprise problem?|A calm, positive response helps you find a way forward~Positive people never have problems~It hides the problem|Positive response leads to solutions.
U|Dedication|Why does courage matter for reaching a goal?|Goals often need you to try scary or hard things~Courage only matters in movies~It doesn't|Courage plus determination.
U|Reflection|Why is feedback after a failure valuable?|It shows exactly what to improve~It means you failed~It's only criticism|Feedback is an opportunity.
U|Perseverance|What does "grit" mean?|Sticking with something hard even when it's not fun~Never feeling tired~Being the best right away|Grit: persist through adversity.
U|Dedication|Why set small daily goals for a big goal?|Small steps add up and keep you consistent~Big goals are impossible~Daily goals are boring|Consistency builds results.
U|Reflection|Why might a setback make you stronger next time?|You learn what to change and how to handle it~Setbacks never help~It proves you'll fail again|Reflection makes setbacks useful.
U|Perseverance|Why might someone quit after one failure?|They see failure as final instead of a step~They're lazy~Quitting is always smart|Perseverance sees failure as a step.
A|Perseverance|You got cut from the team. Which choice shows perseverance?|Ask the coach what to work on and try out again next season~Quit sports forever~Say the coach is unfair and move on|!Moving on can be fine, but blaming the coach skips the lesson.
A|Dedication|You're learning to play guitar, and your fingers hurt. What's the dedicated move?|Keep practicing in shorter sessions while your fingers toughen up~Quit, since it hurts~Only practice when it's fun|Determination plus smart pacing.
A|Reflection|You lost the debate. What's the best reflection question?|"Which argument didn't land, and why?"~"Why are the judges unfair?"~"Why do I even try?"|Reflection is specific and forward-looking.
A|Perseverance|Your science experiment fails the day before the fair. What now?|Explain what happened and what you learned, which still counts as science~Don't show up~Fake the results|!A failed experiment can still be good science. Faking results is never OK.
A|Dedication|Your goal is to make honor roll. It's mid-quarter and you're close. What do you do?|Keep up the work and ask for help on your toughest class~Relax, since you're close~Give up on your toughest class|Consistent effort to the finish.
A|Reflection|You got feedback that your essay was "unfocused." Best response?|Reread it, find where it wanders, and practice outlining next time~Decide you're bad at writing~Argue with the teacher|Feedback is an opportunity.
A|Perseverance|You're losing 0-3 at halftime. What's the gritty team talk?|"Let's fix one thing and win the next play."~"We already lost."~"It's the ref's fault."|Rebound one step at a time.
A|Dedication|Friends want to hang out every day, but you're training for the 5K. What's the move?|Keep your training days and hang out after or on rest days~Skip training this week~Drop your friends|!Balance, not giving up either one.
A|Reflection|You keep forgetting homework. What reflection helps most?|"When do I forget, and what system could fix it?"~"I'm just forgetful."~"Teachers give too much."|Use the challenge to improve.
A|Perseverance|Your art piece gets ripped right before the show. Best response?|Take a breath, repair it or show the sketch, and explain the story~Leave the show~Get mad at everyone nearby|Respond positively to the unexpected.
`,
  shifting: `
R|Perspectives|Before reacting to the new rule, you ask why it was made.||Perspectives: understand the situation.
R|Adjustments|Your field trip is canceled, so you plan a fun class activity instead.||Adjustments: change plans to fit new circumstances.
R|Frame of Mind|When the game gets rained out, you say, "OK, what can we do inside?"||Frame of Mind: solution-focused attitude.
R|Adjustments|Your partner is absent, so you change your part of the presentation.||Adjustments: changing your actions.
R|Perspectives|You look at the problem from your teammate's point of view.||Perspectives: seeking to understand.
R|Frame of Mind|Your seat changes, and you say, "Cool, I'll meet new people."||Frame of Mind: staying positive when conditions change.
R|Perspectives|Before choosing a new strategy, you list your options.||Perspectives: the options and strategies available.
R|Adjustments|The computer is down, so you switch to writing on paper.||Adjustments: changing contexts.
R|Frame of Mind|You hear "plans changed" and say, "Let's find plan B."||Frame of Mind: solution-focused.
R|Adjustments|You change your goal from "win" to "beat my best time" after an injury.||Adjustments: changing objectives.
U|Frame of Mind|Why does a solution-focused attitude help when plans change?|It moves your energy toward what you CAN do~It pretends nothing changed~It makes changes stop happening|Frame of mind shapes what happens next.
U|Perspectives|Why understand a situation before reacting to it?|You can choose a response that actually fits~Reacting fast is always best~Understanding wastes time|Perspectives first.
U|Adjustments|What's an example of adjusting your thinking?|Seeing a schedule change as a chance, not a disaster~Refusing to change~Complaining about it|Adjust thinking, behaviors, or actions.
U|Perspectives|Why list your options when something unexpected happens?|You'll see choices you might miss in the moment~One option is always enough~Options make it confusing|Know the strategies available.
U|Frame of Mind|Why is "This is ruined" an unhelpful thought?|It stops you from looking for a solution~It's always true~It helps you plan|Solution-focused beats stuck-focused.
U|Adjustments|Why might you change your goal instead of quitting?|A new goal keeps you moving when the old one isn't possible~Goals should never change~Quitting is easier|Adjust objectives, keep going.
U|Perspectives|Why ask "What's going on here?" when a friend acts differently?|It helps you understand before you judge~It's nosy~You shouldn't care|Seek to understand.
U|Frame of Mind|How can you stay positive without pretending everything is fine?|Admit it's hard, then focus on what you can do~Smile no matter what~Never talk about it|Real optimism is solution-focused.
U|Adjustments|Why is flexibility useful for teams?|Teams face changes, and flexible members help them adapt~It means you have no opinions~It's only for leaders|Adjusting helps the group.
U|Perspectives|A sub runs class differently than your teacher. Why try to understand their way?|You'll learn more and get along better~Subs are always wrong~It doesn't matter|Perspectives help you adapt.
A|Frame of Mind|Your class party is canceled because of a fire drill schedule change. What's the best response?|"That stinks. Can we ask about doing it Friday instead?"~"This school ruins everything."~Refuse to do any work today|Acknowledge it, then find a solution.
A|Adjustments|You studied for a multiple-choice test, but it's all short answers. What do you do?|Take a breath and use what you studied to explain in your own words~Leave it blank~Argue that it's unfair the whole period|Adjust your strategy in the moment.
A|Perspectives|Your best friend joined a new friend group. What's the most adaptable first step?|Talk to them about it and see what's going on~Assume they hate you~Make a new group to get back at them|Seek to understand first.
A|Frame of Mind|The rain cancels your outdoor game. Your team is grumpy. What do you say?|"Let's run plays in the gym and be extra ready next time."~"Today's pointless."~"Coach should have checked the weather."|Solution-focused leadership.
A|Adjustments|Your family is moving to a new school district next month. Which plan shows adaptability?|Look up the new school's clubs and plan to join one~Refuse to talk about it~Decide you won't make friends there|Adjust contexts and goals.
A|Perspectives|A new rule bans phones at lunch. Before complaining, what's a smart move?|Find out why the rule was made and what options there are~Hide your phone~Start a petition right away|!A petition can be fine, but understand the rule first.
A|Adjustments|Your group's presenter is out sick on presentation day. What do you do?|Split their slides and practice quickly together~Ask to present never~Read their slides with no prep and blame them|Adjust roles and actions.
A|Frame of Mind|You get placed in a class you didn't choose. What's the best mindset?|"What could I get out of this class?"~"This year is ruined."~"I'll just not try."|Solution-focused attitude.
A|Perspectives|Your sub wants things done a new way and you feel annoyed. What's the move?|Hear what the sub wants first, then try it~Tell them your teacher does it better~Ignore the instructions|!Your teacher's way might be better, but understand first.
A|Adjustments|Your bus is 30 minutes late and you'll miss the start of the quiz. What's the best move?|Tell the office, then ask the teacher calmly about making it up~Skip school~Run in and take whatever's left with no word|Adjust actions, communicate.
`,
  firewall: `
R|Safe Practices|"Win 10,000 Glimmer Coins! Log in with your password here →"|0|Never enter your password on a random link. Block it.
R|Respectful Language|A comment says: "nobody likes you lol"|1|Unkind messages get flagged or reported.
R|Reviews Content|"BREAKING: School canceled for the rest of the year!" from an account you've never heard of|2|Check before you share: is the source real?
R|Respectful Language|Your friend posts: "Great game today, everyone!"|3|Kind, true, and safe. Allow it.
R|Safe Practices|A stranger messages: "What school do you go to? What's your address?"|0|Never share personal info with strangers. Block.
R|Reviews Content|A video claims a new snack gives you superpowers.|2|Check claims before you believe or share.
R|Respectful Language|A group chat is making a mean meme about a classmate.|1|Flag it. Don't spread it.
R|Safe Practices|A pop-up says: "Your device has 13 viruses! Download this cleaner now!"|0|Fake warnings are a trap. Block.
R|Reviews Content|Your teacher posts the homework on the class site.|3|A trusted source. Allow.
R|Respectful Language|Someone comments: "Your drawing is awesome, how did you do the shading?"|3|Respectful and kind. Allow.
U|Safe Practices|Why use a different password for each account?||Safe Practices: if one leaks, the others stay safe.
U|Respectful Language|Why think before you type a reply to someone who made you mad?||Respectful Language: words online stick around and hurt.
U|Reviews Content|Why check who made a post before sharing it?||Reviews Content: responsible decisions about what to share.
U|Safe Practices|Why keep your location turned off in most apps?||Safe Practices: protecting personal information.
U|Reviews Content|Why might a photo online be misleading?||Reviews Content: images can be edited or taken out of context.
U|Respectful Language|Why is all caps and name-calling a problem in a group chat?||Respectful Language: tone matters online.
U|Safe Practices|Why log out of accounts on a shared school computer?||Safe Practices: managing your accounts.
U|Reviews Content|Why think about who might see a post in 5 years?||Reviews Content: your digital identity lasts.
U|Respectful Language|Why stand up for someone being teased online?||Respectful Language: your actions online affect others.
U|Safe Practices|Why not click links in messages from people you don't know?||Safe Practices: links can steal info or install harmful apps.
A|Reviews Content|A friend sends a funny but embarrassing photo of another student. "Share it!" they say.|1|!It's funny to them, not to the person in it. Flag it and don't share.
A|Safe Practices|A message from "Your School IT" asks you to confirm your password by replying.|0|!It sounds official, but real IT never asks for your password. Block.
A|Reviews Content|A post says "Phones banned in all US schools starting Monday!" with a news-looking logo.|2|!A news-looking logo isn't proof. Check a real news source.
A|Respectful Language|A classmate posts a bad singing video. Comments are getting mean. What do you do with the mean comments?|1|Flag or report them, and maybe leave a kind one.
A|Safe Practices|A game asks for permission to see your contacts and photos just to play.|0|!It wants way more than a game needs. Block it.
A|Reviews Content|Your squad's official account posts this week's score update.|3|A trusted source with real info. Allow.
A|Respectful Language|"Jk, but you're kind of the worst at this game"|1|!"Jk" doesn't undo the words. Flag it.
A|Safe Practices|A friend asks for your login "just to finish your level for you."|0|!Even friends shouldn't have your password. Block.
A|Reviews Content|An influencer says a supplement made them grow 3 inches in a week.|2|Check claims like this. It's probably an ad.
A|Respectful Language|A comment says: "I disagree with your opinion, but I see your point."|3|Respectful disagreement is OK. Allow.
`,
};

// LOOK-FOR OF THE WEEK cards (Dec 2026): more scenarios so every look-for has at least 6 cards at every
// level, for weeks when one look-for fills most of a run. Same format as above. They are numbered after
// the cards above (ownit-R-11 and on), so the first 30 keep their Ids and any Trait Cards tab edits.
// All are scenario cards (pick the move, the reason, or the bin), never "which look-for is this?", since
// in a focus week that answer would always be the week's look-for.
const TRAIT_CARDS_WEEK_ = {
  ownit: `
R|Consistency|"I told Coach I'd be at every practice, so I set two alarms."|0|Following through on your word is owning it.
R|Consistency|"I said I'd stop interrupting, but my friends talk louder than me, so..."|1|"My friends are louder" explains away a broken promise.
R|Consistency|"I didn't text back like I promised because Maya kept distracting me."|2|Pointing at Maya is blame.
R|Consistency|"I promised to walk the dog, so I'm doing it before I play."|0|Keeping your word before the fun part is owning it.
R|Consistency|"I meant to keep my reading streak going, but the weekend was busy."|1|"Busy" explains away the follow-through.
R|Principles|"I saw the test answers by accident, so I told the teacher right away."|0|Doing right when no one would know is owning it.
R|Principles|"I only copied because the whole group chat had the answers."|1|"Everyone had them" is an excuse.
R|Principles|"The cashier should have counted better. Not my problem I got extra."|2|Pointing at the cashier is blame.
R|Principles|"I found $20 in the hallway and turned it in to the office."|0|Doing the honest thing on your own is owning it.
R|Principles|"I took the extra cookie because the sign wasn't clear."|1|A confusing sign is an excuse when you knew the rule.
U|Responsibility|Why does saying "That was my mistake" build trust?|People learn you'll be honest even when it costs you~It makes the mistake disappear~It gets you out of consequences|Owning your actions and their results builds trust.
U|Responsibility|What's the difference between a reason and an excuse?|With a reason, you still own it and fix it~There is no difference~An excuse is just a longer reason|Owning it means a plan, not just an explanation.
U|Responsibility|Why fix an accident, even if you didn't mean it?|Responsibility covers the results of your actions, not just what you meant~Accidents don't count~Only adults have to fix things|You own results, too.
U|Consistency|Why does keeping small promises matter?|People learn they can count on your word every time~Small promises don't count~So you can break the big ones|Consistency: actions match words over time.
U|Consistency|A friend keeps saying they'll change, but nothing changes. What's missing?|Actions that match their words over time~More promises~A louder apology|Words only count when actions follow.
U|Principles|Why does doing right when no one is watching matter so much?|It shows your choices come from your values, not from getting caught~It doesn't, since nobody knows~It only matters at school|Principles: ethical even when unwatched.
U|Principles|Why can "everyone does it" still be the wrong choice?|Your principles don't change based on what others do~Because you might get caught~It can't be wrong if everyone does it|Principles hold even in a crowd.
U|Principles|Why give back extra change the cashier gave you by mistake?|It isn't yours, no matter whose mistake it was~So you can brag about it~Because cameras might see|Principles: honest no matter who slipped up.
A|Responsibility|You left your group's poster at home on presentation day. What's the integrity move?|Tell the group now and offer a fix, like presenting from the slides~Say your mom forgot to put it in the car~Stay home sick|Own it fast and bring a plan.
A|Consistency|You told your teacher you'd use your planner daily. It's Thursday and you skipped two days. What now?|Start again today and tell the teacher how it's going~Throw the planner out~Fill in the missed days so it looks done|!Faking it looks consistent but isn't. Restart honestly.
A|Consistency|You said you'd sit with the new kid at lunch all week. Wednesday, your friends invite you over. What do you do?|Keep your word, or invite the new kid to come along~Ditch the new kid just for one day~Pretend you forgot|Keep your word, even when a better offer comes.
A|Consistency|You promised to return a friend's charger tomorrow, but you might need it tonight. What's the move?|Ask your friend if you can keep it one more night~Keep it and say nothing~Say you lost it|Change plans only honestly and together.
A|Consistency|You told your squad you'd turn in Trait Dough every week, and you missed one. What shows consistency?|Get back on track this week, no excuses~Quit, since the streak is broken~Say the bills ran out|!One miss doesn't end consistency. Quitting does.
A|Principles|A friend finds a glitch that gives extra Pebbles in the Arcade. What do you do?|Don't use it, and let an adult know about the glitch~Use it once to see if it works~Use it, since the game allows it|!"The game allows it" isn't the same as fair.
A|Principles|A sub marks you present for a class you were late to. What's the move?|Tell the sub or your teacher the truth~Say nothing, since it helps you~Tell friends to try it too|Honest even when the mistake helps you.
A|Principles|Your group wants to say everyone helped equally, but one person did nothing. What do you say?|"Let's be honest about who did what and find a fair fix."~Go along so no one gets in trouble~Say you did the most work|!Covering for someone feels kind, but it isn't honest.
`,
  notyet: `
R|Persistence|Which one shows persistence?|You try the hard puzzle again the next day, and the next~You quit the puzzle after one try~You look up the answer right away|Persistence: sustained effort on hard things.
R|Persistence|Which choice shows persistence?|You practice your lines all week until you know them~You skip practice when it gets boring~You ask someone else to take your part|Persistence: keep going over time.
R|Persistence|Which student is showing persistence?|Ava misses the quiz, studies, and retakes it~Ben stops after his first wrong answer~Cal says the quiz is rigged|Persistence: trying again with effort.
R|Persistence|Which example shows persistence?|You work on the same song every day until you can play it~You switch songs every time one gets hard~You only play songs you already know|Persistence: steady effort through the hard part.
R|Feedback|Which one shows using feedback?|You fix the two things your teacher circled, then resubmit~You read your grade and toss the paper~You argue with every comment|Feedback: use it to improve.
R|Feedback|Which student is seeking feedback?|Mia asks, "What part of my speech was confusing?"~Leo hides his speech until it's due~Zoe says her speech is already perfect|Feedback: ask for it to grow.
R|Feedback|Which one shows feedback in action?|Coach says "bend your knees," and you do it on the next shot~You shoot the same way as before~You tell the coach you know better|Feedback: put it to use.
R|Mindset|Which one shows a growth mindset?|"This is hard. That means I'm learning something."~"I'm just not a math person."~"Hard stuff is for smart kids."|Mindset: challenges are chances to grow.
R|Mindset|Which student is embracing a challenge?|Eli tries out for the hardest role in the play~Kai picks the part with no lines so he can't mess up~Rae skips tryouts|Mindset: open to challenges.
R|Mindset|Which one shows a growth mindset after a mistake?|"Now I know what to do differently next time."~"I always mess up."~"That one doesn't count."|Mindset: mistakes help you grow.
R|Awareness|Which one shows awareness of how learning works?|"My handwriting got neater because I practiced daily."~"I just have good handwriting."~"My new pen did it."|Awareness: practice builds skill.
R|Awareness|Which student knows where their skill came from?|Nia knows daily flash cards made her times tables fast~Sam thinks he was born knowing them~Tess thinks it was luck|Awareness: effort builds ability.
R|Awareness|Which one shows awareness?|You notice you forget Spanish words when you stop practicing~You decide forgetting means you're bad at Spanish~You decide Spanish is just impossible|Awareness: learning is kept through practice.
R|Awareness|Which statement shows awareness of learning?|"If I keep practicing, I'll keep this skill."~"Once I learn it, I have it forever."~"Some people just know things."|Awareness: practice maintains learning.
U|Persistence|Why is "I'll try one more way" a strong thing to say?|It keeps you on the problem with a new approach~It means you'll never stop~It shows you're bored|Persistence can mean a new strategy, not just more effort.
U|Persistence|Why do big goals usually need persistence?|They take many small efforts over a long time~They're mostly luck~They happen on the first try|Sustained effort over time reaches big goals.
U|Persistence|Your friend keeps shooting free throws after missing 10 in a row. What does that show?|They know effort over time builds the skill~They don't care about missing~They want attention|Persistence keeps going through misses.
U|Persistence|Why might a hard problem be worth staying with?|Working through it grows your skill more than an easy one~Hard problems are usually wrong~It isn't worth it, so skip it|Persistence on hard things builds growth.
U|Feedback|Why ask, "What's one thing I could do better?"|It gets you one clear next step to improve~It makes people like you~It ends the conversation|Specific feedback is easy to use.
U|Feedback|Why can a classmate's feedback be useful?|They notice things you can't see in your own work~Classmates always know more than teachers~It never is|Feedback gives you a new view.
U|Feedback|Why does using feedback matter more than just hearing it?|You only improve when you change something~Hearing it is enough~Feedback is just for grades|Feedback: seek it and use it.
U|Mindset|Why does "I'm not good at this yet" help?|It reminds you skills grow with effort~It's an excuse~It means you'll quit soon|"Yet" opens the door to growth.
U|Mindset|Why might someone pick an easy task just to look smart?|They worry mistakes would prove they aren't smart~Easy tasks teach more~They love challenges|A fixed mindset avoids challenges to protect an image.
U|Mindset|How can a challenge help your brain?|Struggling with something new builds new skills~Challenges only cause stress~Your brain stays the same either way|Mindset: embrace challenges to grow.
U|Awareness|Why do skills fade when you stop practicing?|Learning is kept up through continual practice~Skills never fade~Your brain gets bored of them|Awareness: practice keeps skills.
U|Awareness|You got better at a video game over a month. What explains it?|Practice and effort built your skill~The game got easier by itself~Pure luck|Awareness: effort grows ability.
U|Awareness|Why is "I'm just naturally bad at art" usually not true?|Most skills grow with practice and effort~Talent is the only thing that matters~Art can't be learned|Abilities develop over time.
U|Awareness|Why track your progress on something you're learning?|Seeing growth shows you your effort is working~To beat everyone else~It doesn't help|Awareness of growth fuels more effort.
A|Persistence|You're on page 3 of a hard book and want to quit. What's the persistence move?|Set a goal of one chapter, then decide~Quit and say books are boring~Skip to the last page|Small goals keep you going.
A|Persistence|You lost your science notes the night before the quiz. What do you do?|Study from the textbook and a friend's notes~Don't study at all~Tell the teacher you can't take it|!It feels unfair, but persistence finds another way.
A|Persistence|Your band's first concert went badly. The next one is in a month. Best plan?|Practice the rough parts a little every day~Quit the band~Practice once, the night before|Persistence: sustained effort over time.
A|Feedback|Your teacher writes "add evidence," but you aren't sure what that means. What now?|Ask the teacher to show you an example~Add random facts~Ignore that comment|Clarify feedback so you can use it.
A|Feedback|A teammate says your passes are too slow. You think they're fine. What's the growth move?|Ask the coach or watch a clip, then decide what to change~Tell them to mind their own business~Pass even slower|!You don't have to agree right away, but check it out.
A|Feedback|Two people give you opposite feedback on your essay. What do you do?|Try what makes it clearer, and ask your teacher~Ignore both of them~Pick the nicer comment|Use feedback thoughtfully.
A|Mindset|You can retake a test for a higher grade, but you'd have to study again. What shows a growth mindset?|Retake it and study what you missed~Keep the grade so you can't fail twice~Retake it without studying|Mindset: choose growth over safety.
A|Mindset|A friend says, "Don't take Spanish, it's too hard." You're interested. What do you think?|"Hard means I'll learn a lot. I'll try it."~"They're right, I'll skip it."~"I'll take it but not really try."|Embrace challenges.
A|Mindset|A classmate solves a problem way faster than you. What's a growth-mindset thought?|"I wonder how they did it. I'll ask."~"They're just smarter."~"I'll never be that fast."|!Comparing can sting. Curiosity turns it into learning.
A|Mindset|You made a big mistake during your class presentation. What do you tell yourself after?|"Now I know what to practice for next time."~"I'm never presenting again."~"Everyone thinks I'm dumb now."|Mistakes are information.
A|Awareness|You want to type faster for a class project. Which plan shows you know how learning works?|Use a typing game 10 minutes a day~Type one long paper the night before~Wait until you're older|Steady practice builds skill.
A|Awareness|Math was easy last year, so you stopped doing homework. Now you're falling behind. What's the aware move?|Notice the slide and get back to daily practice~Blame the new teacher~Decide you lost your math brain|!Strong students still need practice to keep skills.
A|Awareness|A friend says, "You're so lucky you're good at drawing." What's an aware answer?|"Thanks! I draw a little almost every day."~"Yeah, I was born good at it."~"It's just luck."|Name the practice behind the skill.
A|Awareness|You want to keep your swim skills over the winter. What's the plan?|Swim once a week at the community pool~Don't swim until summer~Only watch swim videos|Learning is kept up through practice.
`,
  switchback: `
R|Gathering Information|Which one is gathering information?|Asking three classmates why they skip breakfast~Picking a fix before asking anyone~Guessing why people skip it|Gathering Information: collect facts and views first.
R|Gathering Information|Which student is gathering information?|Ty reads the rules before planning the game booth~Jen builds the booth and reads the rules later~Max copies last year's booth|Gathering Information: know the facts first.
R|Gathering Information|Which choice is gathering information?|Counting how many bikes use the rack each morning~Ordering a bigger rack right away~Complaining that the rack is full|Gathering Information: get real data.
R|Gathering Information|Which one shows gathering information?|You check the weather and the trail map before the hike~You start hiking and hope~You ask nobody and go|Gathering Information: learn what you need before you go.
R|Analyzing Information|Which one is analyzing information?|Comparing two reviews to see which one gives real reasons~Believing the first review you read~Sharing a review without reading it|Analyzing: is it accurate and relevant?
R|Analyzing Information|Which student is analyzing?|Jae sorts the survey answers to find the most common one~Lu reads one answer and decides~Kim throws out answers she doesn't like|Analyzing: look for patterns in what you gathered.
R|Analyzing Information|Which one shows analyzing information?|Checking if a fact in a video has a source~Liking the video because it's popular~Believing it because it's loud|Analyzing: test for accuracy.
R|Analyzing Information|Which one is analyzing?|You notice the late buses are always on rainy days~You decide buses are late for no reason~You stop noticing the buses|Analyzing: find what the information means.
R|Identifying Solutions|Which one is identifying solutions?|Listing four ways to stop the hallway jam~Doing the first thing anyone says~Saying the jam can't be fixed|Identifying Solutions: consider possibilities.
R|Identifying Solutions|Which student is identifying solutions?|Gia lists pros and cons for three study plans~Raj picks a plan without thinking~Bo says studying never works|Identifying Solutions: compare your options.
R|Identifying Solutions|Which one shows identifying solutions?|Your group sketches three ways to build the bridge~Your group copies the first bridge online~Your group skips the bridge|Identifying Solutions: several options before choosing.
R|Identifying Solutions|Which choice is identifying solutions?|Asking, "What else could we try?"~Saying, "We've always done it this way."~Saying, "Nothing will work."|Identifying Solutions: look for possibilities.
R|Taking Action|Which one is taking action?|Your club picks a plan and signs up for a room today~Your club keeps talking about plans every week~Your club waits for a teacher to decide|Taking Action: decide and do it.
R|Taking Action|Which student is taking action?|Dev chooses the best idea and starts building it~Ana keeps adding ideas to the list~Will waits for a sign|Taking Action: put the solution to work.
R|Taking Action|Which one shows taking action?|You use the supplies you have to start the model now~You wait to buy perfect supplies~You ask someone else to start|Taking Action: use available resources.
R|Taking Action|Which choice is taking action?|After choosing a study plan, you start it tonight~You pick a plan and forget it~You keep searching for a better plan|Taking Action: follow through on the decision.
R|Reflecting|Which one is reflecting?|"Our booth was busy at first, then slow. Why?"~"It's over, who cares?"~"It was the other booth's fault."|Reflecting: think about the outcome.
R|Reflecting|Which student is reflecting?|Zara writes what worked and what to change after the play~Ian goes straight to the next play~Leo says the play was perfect|Reflecting: learn from the outcome.
R|Reflecting|Which one shows reflecting?|After the test, you check which kind of question you missed most~You throw the test away~You decide tests are pointless|Reflecting: adjust based on results.
R|Reflecting|Which choice is reflecting?|Asking your team, "What would we do differently next time?"~Blaming one teammate~Never talking about it again|Reflecting: look back to move forward.
U|Gathering Information|Why gather information from more than one person?|One person might not see the whole problem~One person is always enough~It makes the problem bigger|Gathering Information: more perspectives, fuller picture.
U|Gathering Information|Why find out the facts before solving a problem?|So you fix the real problem, not a guess~So the problem takes longer~Facts don't matter|Good decisions start with good information.
U|Gathering Information|Why is a survey useful before planning a school dance?|It shows what students actually want~It wastes time~Only the planners' opinions matter|Gather data and perspectives.
U|Gathering Information|Why read the directions before starting a project?|They tell you what's needed so you don't redo work~Directions are optional~To make it take longer|Gathering Information: know what's expected.
U|Analyzing Information|Why check if a source is trustworthy?|Wrong information leads to wrong conclusions~All sources are the same~Trustworthy means popular|Analyzing: accuracy matters.
U|Analyzing Information|Why look for patterns in your data?|Patterns show what's really going on~Patterns are just luck~Data has no patterns|Analyzing turns information into meaning.
U|Analyzing Information|Why might a really loud claim still be wrong?|How loud or popular it is doesn't make it accurate~Loud claims are always right~It can't be wrong|Analyzing: check evidence, not volume.
U|Analyzing Information|Why ask, "Does this information actually matter here?"|Some facts are true but don't help with this problem~All facts matter equally~To skip the work|Analyzing: is it relevant?
U|Identifying Solutions|Why think about the downsides of each solution?|It helps you pick the one that works best~Downsides don't matter~To make everyone worried|Identifying Solutions: weigh the options.
U|Identifying Solutions|Why is "there's only one way" risky thinking?|You might miss a better option~There is always only one way~It makes you faster|Consider many possibilities.
U|Identifying Solutions|Why use evidence to choose a solution?|Evidence makes the choice sound, not a guess~Evidence slows you down~Feelings are always better|Sound judgment uses evidence.
U|Identifying Solutions|Why ask people with different ideas for solutions?|They suggest options you'd never think of~To start arguments~So no one decides|More minds, more possibilities.
U|Taking Action|Why is choosing and acting important after planning?|A plan does nothing until someone acts on it~Planning is the whole job~Acting is someone else's job|Taking Action: decide, then do.
U|Taking Action|Why start with the resources you already have?|It lets you begin now instead of waiting~Resources don't matter~So you can buy more later|Use available resources.
U|Taking Action|Why can waiting for a "perfect" plan be a problem?|It can keep you from ever starting~Perfect plans are easy~Waiting always helps|Taking Action: good and done beats perfect and stuck.
U|Taking Action|Why give each teammate a job when taking action?|Clear jobs get the plan moving~So someone can be blamed~Jobs slow teams down|Taking Action: organize the doing.
U|Reflecting|Why reflect after a project ends?|You learn what to keep and what to change next time~The project is over, so it doesn't matter~To find who to blame|Reflecting: interpret the outcome.
U|Reflecting|Why is "What would I do differently?" a strong question?|It turns your experience into a plan for next time~It means you failed~It's not useful|Reflecting leads to adjustment.
U|Reflecting|Why reflect on what went well, too?|So you can repeat it on purpose~Good things don't need thinking~It's bragging|Reflect on success as well as failure.
U|Reflecting|Why write down what you learned after solving a problem?|You'll remember it next time a similar problem shows up~Writing is extra work for nothing~So the teacher sees it|Reflecting saves lessons for later.
A|Gathering Information|Your class wants a new lunch menu item. What's the first step?|Survey students about what they'd eat~Pick your favorite food~Ask the principal to choose|Gather perspectives first.
A|Gathering Information|Your bike keeps squeaking. Before buying anything, what do you do?|Figure out where the squeak comes from~Buy a new bike~Ride it louder|!Fixing is the goal, but first find the real problem.
A|Gathering Information|You're picking a project topic. What's the smart first move?|Read a little about a few topics to see what has enough info~Pick the first word you see~Copy a friend's topic|Gather information before deciding.
A|Gathering Information|Your team says the game booth was a flop. What do you need before you fix it?|Facts, like how many came and what they said~A brand-new booth idea~Someone to blame|Gather information about what really happened.
A|Analyzing Information|A post says your favorite snack is being discontinued. What's the analyzing move?|Check the company's own site or a real news source~Panic and buy 20 bags~Share it with everyone|Check accuracy before acting.
A|Analyzing Information|Your survey shows 8 of 10 kids want a later start, but you only asked your friends. What do you notice?|The sample isn't fair, so the result might be off~The result is definitely right~Surveys never work|!The number looks strong, but who you asked matters.
A|Analyzing Information|Two classmates tell different stories about what happened at recess. What's the analyzing move?|Look for what both agree on and ask someone else who saw it~Believe your closer friend~Ignore both|Weigh accuracy and evidence.
A|Analyzing Information|You have 15 facts for your report but only room for 5. What do you do?|Pick the 5 that best support your main point~Pick the 5 shortest~Squeeze all 15 in tiny text|Analyzing: relevance.
A|Identifying Solutions|The class pet needs care over break. What's the best problem-solving move?|List a few options, like a sign-up schedule, and pick the best~Leave extra food and hope~Say it's not your problem|Consider possibilities, then decide.
A|Identifying Solutions|Your team's robot is too heavy for the ramp. What's the best next step?|Brainstorm a few ways to make it lighter or stronger~Push it up by hand~Give up on the ramp|Several options lead to a sound choice.
A|Identifying Solutions|You keep running late in the morning. What's the best problem-solving move?|List a few fixes, like packing the night before, and try one~Just run faster~Blame your alarm|Identify possible solutions.
A|Identifying Solutions|Two friends both want you at their party on the same night. What's the problem-solving move?|Think of options, like going to both for a while~Pick one and ignore the other~Don't go to either and say nothing|!Ignoring it feels easier, but solving it keeps both friendships.
A|Taking Action|Your team decided to make posters for the canned food drive. It's Monday. What now?|Grab supplies and make the first poster today~Plan more next week~Wait until someone else starts|Act on the decision.
A|Taking Action|You decided to ask the teacher for help with fractions. What's the action?|Go at the start of lunch today and ask~Think about asking for a week~Wait for the teacher to notice|Taking Action: do it.
A|Taking Action|Your group chose the best idea but nobody wants to start. What helps most?|Split the first tasks and set a check-in time~Pick a new idea~Have one person do it all|Use resources and roles to act.
A|Taking Action|You planned to clean your room to find your library book. It's late. What's the best action?|Search the most likely spots now, then finish tomorrow~Skip it and pay the fine~Plan a bigger cleanup someday|!A smaller action now beats a perfect plan later.
A|Reflecting|Your fundraiser made $50 instead of $200. What's the best reflection?|Look at what drew people and what didn't, then change it~Decide fundraisers don't work~Blame the weather|Reflect, then adjust.
A|Reflecting|You finished your project early and got an A. What's a good reflection?|Notice what helped, like starting early, so you can repeat it~Don't think about it, it worked~Decide you never need to plan|Reflect on success too.
A|Reflecting|Your science experiment gave a weird result. What's the best reflection?|Check your steps and think about what might have changed it~Change the numbers to look right~Throw it out|!Faking a result is never OK. Reflect on what happened.
A|Reflecting|Your team argued a lot during the project. Now it's done. What's a helpful reflection?|Talk about how to make decisions better next time~Never work with them again~Pretend it was fine|Reflecting improves the next one.
`,
  remix: `
R|Original Ideas|Which one is an original idea?|A recess game that mixes four square and trivia~Playing four square the normal way~Watching others play|Original Ideas: something new.
R|Original Ideas|Which student has an original idea?|Lia turns her history notes into a comic strip~Max copies the notes from the board~Jo skips the notes|Original Ideas: a fresh way to do it.
R|Original Ideas|Which one shows original thinking?|A bake sale where every treat is named after a teacher~A bake sale like last year's~No bake sale this year|Original Ideas: a new twist.
R|Original Ideas|Which choice is an original idea?|Using old cereal boxes to build a marble run~Buying a marble run kit~Saying marble runs are boring|Original Ideas: imagining new uses.
R|Techniques|Which one is a creativity technique?|Setting a timer and listing as many ideas as you can~Waiting for an idea to show up~Using the first idea only|Techniques: ways to generate ideas.
R|Techniques|Which student is using a technique to get feedback?|Ana shows her sketch and asks, "What's confusing?"~Ben hides his sketch~Cy says his sketch is done|Techniques: ways to get feedback.
R|Techniques|Which one is a technique to see your idea?|Drawing a quick sketch of your invention~Keeping it all in your head~Telling someone else to imagine it|Techniques: visualizing.
R|Iteration|Which one shows iteration?|Testing your paper boat, fixing the leak, and testing again~Building one boat and quitting~Buying a boat|Iteration: improve and repeat.
R|Iteration|Which student is iterating?|Ari changes his drawing after a friend's feedback, then shares again~Bea never shows her drawing~Cal throws his away|Iteration: feedback, change, repeat.
R|Iteration|Which choice shows iteration?|Version 2 of your slide has bigger text after people squinted at version 1~You make one slide and never look again~You add more text|Iteration: design keeps improving.
R|Implementation|Which one shows implementation thinking?|Your skit has to fit in 3 minutes, so you cut a scene~Your skit runs 10 minutes anyway~You skip the skit|Implementation: work within limits.
R|Implementation|Which student is thinking about implementation?|Mo checks what supplies the art room has before planning~Nia plans with supplies the school doesn't have~Ty plans nothing|Implementation: know your resources.
R|Implementation|Which one shows implementation?|Your garden plan uses only the sunny corner of the yard~You plant everywhere, even the shade~You never plant|Implementation: fit the idea to the place.
R|Implementation|Which choice shows implementation?|You turn your big idea into a smaller one you can finish this week~You keep the giant idea and never start~You drop the idea|Implementation: from idea to reality.
U|Original Ideas|Why ask "What if we did the opposite?"|It flips your thinking and sparks new ideas~It's just silly~It always gives the wrong answer|Original ideas come from new angles.
U|Original Ideas|Why can an "odd" idea be worth sharing?|It might lead the group somewhere new~Odd ideas are embarrassing~Only normal ideas work|Originality needs room for odd ideas.
U|Original Ideas|Why look at how other fields solve problems?|Borrowing and remixing ideas can create something new~Other fields don't matter~It's copying|Combining ideas creates originality.
U|Techniques|Why brainstorm silently before sharing?|Everyone gets ideas down before the loudest voice takes over~It's faster to talk~Silence is boring|Techniques shape what ideas appear.
U|Techniques|Why make a quick, rough model first?|It shows problems early, before you spend a lot of time~Rough models are useless~So you never finish|Prototyping is a creativity technique.
U|Techniques|Why use a mind map?|It shows how ideas connect so you find new ones~It's just decoration~It replaces thinking|Techniques help you imagine.
U|Techniques|Why ask for feedback from someone who isn't your friend?|They may notice things your friends won't say~Friends always lie~Feedback should be avoided|Techniques for honest feedback.
U|Iteration|Why test an idea before the final version?|Testing shows what to fix while it's easy to change~Testing wastes time~Final versions never change|Iteration: test, learn, improve.
U|Iteration|Why is a "failed" version still useful?|It shows you what to change next~It proves the idea is bad~It isn't useful|Each version teaches the next.
U|Iteration|Why make small changes between tests?|You can tell which change made it better~Big changes are always better~Changes don't matter|Iteration works best in steps.
U|Implementation|Why does a budget matter for a creative project?|It shapes which ideas can actually happen~Budgets kill creativity~Money doesn't matter|Implementation: real limits.
U|Implementation|Why think about who will use your design?|It has to work for real people in real places~Users don't matter~So it looks cooler|Implementation: fit the situation.
U|Implementation|Why plan the steps to build your idea?|Steps turn a cool idea into something real~Planning ruins the fun~Ideas build themselves|Implementation: idea to action.
U|Implementation|Why can a limit help creativity?|It pushes you to find clever ways to make it work~Limits only stop ideas~Limits don't exist|Constraints can spark creativity.
A|Original Ideas|Your class needs a way to welcome new students. Which idea is most original?|A scavenger hunt led by student "trail guides"~A welcome sign~A paper with the rules|!A sign is nice, but the hunt is a new possibility.
A|Original Ideas|You're writing a story for class and it feels boring. What's the original move?|Tell it from the point of view of the class pet~Make it longer~Copy a story you liked|A new angle makes it fresh.
A|Original Ideas|Your squad needs a new chant. Everyone suggests old ones. What do you do?|Remix a popular song beat with your squad's mascot~Use last year's chant~Skip the chant|Combine ideas into something new.
A|Techniques|Your group is stuck and arguing over one idea. Which technique helps?|Everyone sketches 3 ideas, then you vote~Keep arguing~Let the teacher decide|Structured techniques unstick groups.
A|Techniques|You want honest feedback on your game design. Which technique works best?|Watch someone play it without helping, and take notes~Ask, "You like it, right?"~Don't show anyone|!"You like it, right?" asks for praise, not feedback.
A|Techniques|You can't picture how your invention would work. What's the best technique?|Build a quick cardboard model~Keep thinking harder~Give up on it|Visualize with a prototype.
A|Techniques|Your brainstorm only has 2 ideas. What's the best technique to get more?|Ask "What if?" about each part of the problem~Pick one of the two~Stop brainstorming|Techniques generate more options.
A|Iteration|Your poster test: people walk by without looking. What's the iterate move?|Change the headline and colors, then watch again~Keep it the same~Take it down forever|Iterate on what you observe.
A|Iteration|Your homemade slime is too sticky. What's the best move?|Change one ingredient a little and test again~Add everything at once~Throw it out|Small changes plus testing.
A|Iteration|Your short film got feedback that the middle drags. What do you do?|Trim the middle, then show a new viewer~Add more scenes~Ignore it, you like it|Use feedback for the next version.
A|Implementation|Your mural idea needs 20 colors, but you have 6. What's the best move?|Redesign it with 6 colors and mixing~Paint it with 6 and leave gaps~Cancel the mural|Adapt to the resources you have.
A|Implementation|Your club wants a huge event, but you only have 2 weeks. What's the move?|Start with a smaller event now and grow it later~Plan the huge event anyway~Do nothing|Fit the idea to the time.
A|Implementation|Your invention needs electricity, but the fair table has no outlet. What do you do?|Switch to batteries or a hand crank~Run a long cord across the gym~Skip the fair|!A long cord might work, but it's a tripping danger. Adapt safely.
A|Implementation|Your class garden idea gets a yes, but only one small bed. What's the best plan?|Pick the plants that grow best in a small space~Plant everything and crowd it~Say it's not worth it|Implementation: plan for the space.
`,
  ropeteam: `
R|Collaboration|Which one shows collaboration?|Your team agrees on one goal before splitting the work~Everyone works alone and staples it together~One person does it all|Collaboration: a common goal, planned together.
R|Collaboration|Which team is collaborating?|Team A checks in to make sure their parts fit~Team B never talks until the due date~Team C lets the leader decide everything|Collaboration: interdependent work.
R|Collaboration|Which choice shows collaboration?|"Let's decide the topic together."~"I already picked the topic for us."~"Whatever, I don't care."|Collaboration: shared decisions.
R|Dynamics|Which one shows good team dynamics?|The fast typist types while the artist draws~Everyone fights over the markers~The artist types and the typist draws|Dynamics: use each person's skills.
R|Dynamics|Which team uses dynamics well?|They ask each member what they're good at first~They give jobs randomly~The loudest person picks all the jobs|Dynamics: match jobs to strengths.
R|Dynamics|Which one shows good dynamics?|The organized student keeps the team's checklist~Nobody tracks anything~Everyone tracks it differently|Dynamics: the right role for each person.
R|Dynamics|Which one shows team dynamics?|The team asks the quiet member for their idea~The team talks over the quiet member~The quiet member is given nothing to do|Dynamics: everyone contributes.
R|Compromise|Which one shows compromise?|You wanted soccer, they wanted kickball, so you play one of each~You refuse to play~You make them play soccer|Compromise: value others' ideas.
R|Compromise|Which student is compromising?|Ty adds a teammate's joke to his part of the skit~Mo cuts every idea that isn't his~Al stops helping|Compromise: build in others' ideas.
R|Compromise|Which choice shows compromise?|"Your intro and my ending could work together."~"My way or nothing."~"Fine, do whatever."|Compromise: blend ideas.
R|Compromise|Which example shows compromise?|Your team uses a mix of everyone's colors on the logo~One person picks all the colors~Your team argues and never finishes|Compromise: everyone's ideas count.
R|Accountability|Which one shows accountability?|You finish your slide by the time you promised~You say "I'll do it later" again~You hope someone else does it|Accountability: own your part.
R|Accountability|Which team shows accountability?|They agree on who does what and check in each day~They assume it'll work out~They blame each other at the end|Accountability: mutual expectations.
R|Accountability|Which choice shows accountability?|You tell the team, "I'm behind, here's my plan."~You go quiet and hope~You say someone else had your part|Accountability: honest about your part.
U|Collaboration|Why plan together before dividing the work?|So every part fits the same goal~Planning is a waste~So one person can do it all|Collaboration starts with a shared plan.
U|Collaboration|Why do teams need to talk during the work, not just at the start?|Parts depend on each other and can change~Talking slows things down~They don't need to talk|Collaboration is interdependent.
U|Collaboration|Why is a team's goal more than each person's goal?|The team only wins when the parts work together~It isn't, it's the same~Only the leader's goal matters|Collaboration: a common goal.
U|Collaboration|Why should everyone have a say in big team decisions?|People work harder on plans they helped make~It's a rule~So decisions take forever|Collaboration: shared decision-making.
U|Dynamics|Why might a team ask someone to try a new role?|It can grow their skills and help the team~To embarrass them~Roles should never change|Dynamics: people grow in new roles.
U|Dynamics|Why does a team need different kinds of people?|Different skills cover more of the work~Everyone should be the same~Differences cause problems only|Dynamics: a mix of strengths.
U|Dynamics|Why notice how your teammates are feeling?|Team mood affects how well everyone works~Feelings don't matter in teams~Only the leader should notice|Dynamics include how people work together.
U|Compromise|Why does compromise take listening first?|You can't blend ideas you haven't heard~Listening means giving up~It doesn't|Compromise values others' perspectives.
U|Compromise|Why might a compromise idea be better than either first idea?|It combines the strengths of both~Compromise ideas are always worse~It's just a tie|Blending ideas can beat both.
U|Compromise|What's a sign a "compromise" isn't fair?|One person always gives in~Everyone gives a little~Everyone feels heard|Real compromise is shared.
U|Accountability|Why tell your team early when you're behind?|They can help or adjust before it's too late~So they'll do it for you~It's better to hide it|Accountability keeps trust.
U|Accountability|Why does trust grow when teammates do what they say?|Everyone learns they can count on each other~Trust is automatic~It doesn't change trust|Accountability builds trust.
U|Accountability|Why set check-ins with your team?|Everyone sees who's on track and can help~To catch people being lazy~Check-ins waste time|Accountability: mutual expectations.
U|Accountability|Why own your part when the team loses?|It helps the team learn and keeps trust strong~It makes you look bad~Only the leader should|Accountability means owning results together.
A|Collaboration|Your team finished all the parts, but they don't match in style. What now?|Meet and agree on one style, then update the parts together~Turn it in anyway~Redo all of it yourself|Collaboration: connect the pieces.
A|Collaboration|Two teammates already decided the plan without the rest of you. What's the best move?|Ask to go over the plan together so everyone can add to it~Quit the group~Do your own plan secretly|Collaboration includes everyone in decisions.
A|Collaboration|Your team has a group chat, but one member isn't on it. What do you do?|Add them or share updates in person~Leave them out, it's easier~Tell them it's their problem|Collaboration keeps everyone connected.
A|Collaboration|Your team is behind and wants to split up and work alone. What's the best plan?|Split up, but agree on a check-in so the parts fit~Split up and never check in~Have one person do everything|!Splitting up can be fine, but only with a shared plan.
A|Dynamics|Your teammate is great at drawing but hates presenting. What's the best move?|Let them make the visuals and have someone else present~Make them present so they grow~Leave them out of the project|!Growing is good, but use strengths when time is short.
A|Dynamics|Two teammates keep arguing and the work stops. What helps the team most?|Give them different parts and set a calm check-in~Pick a side~Ignore it and hope|Dynamics: shape roles so the team moves.
A|Dynamics|Your team needs someone to keep time, and you notice you're good at it. What do you do?|Offer to be the timekeeper~Wait for someone to ask~Keep time secretly|Dynamics: offer your strengths.
A|Compromise|Your team wants a skit, but one member wants a poster. What's a good compromise?|Add a poster as the skit's backdrop~Vote and ignore the poster person~Do both separately|Blend ideas into one plan.
A|Compromise|You and a teammate disagree on the project title. What do you do?|Each suggest two titles and pick one together~Keep yours no matter what~Let them pick, then complain|Compromise: find middle ground.
A|Compromise|A teammate's idea is good, but you think yours fits better. What's the move?|Explain why, listen to them, and look for a mix~Stay quiet and stop helping~Go with yours without asking|!Speaking up is OK. Listening makes it compromise.
A|Compromise|Your squad can't agree on the event theme. Time is running out. What helps?|Pick the parts everyone likes from each theme~Make the leader choose alone~Skip the event|Compromise blends ideas.
A|Accountability|You realize you forgot to email your part to the team. It's due in an hour. What do you do?|Send it now and let them know right away~Say your email broke~Hope they have a copy|Own it and fix it fast.
A|Accountability|Your teammate keeps saying "I'll do it" but never does. What's the move?|Talk to them about a clear deadline and offer help~Do it yourself and say nothing~Complain about them to others|!Doing it for them avoids the talk, but accountability needs it.
A|Accountability|Your team got a low grade because your section was weak. What do you say?|"My part needed more work. I'll put in more next time."~"The others' parts were weak too."~"The rubric was unfair."|Accountability means owning your part.
`,
  signal: `
R|Active Listening|Which one shows active listening?|"So you're saying the bus left early? That's annoying."~"Anyway, guess what happened to me."~Scrolling your phone while they talk|Active Listening: show you heard it.
R|Active Listening|Which student is actively listening?|Jo turns toward the speaker and asks a follow-up~Mo plays with his pencil and looks away~Bo waits to talk about himself|Active Listening: full attention.
R|Active Listening|Which choice shows active listening?|Letting your friend finish before you answer~Cutting in with your own story~Finishing their sentences for them|Active Listening: let them finish.
R|Meaningful Inquiry|Which one is a meaningful question?|"What part of the project feels hardest?"~"Why are you so slow?"~"Is it done yet?"|Meaningful Inquiry: questions that help you understand.
R|Meaningful Inquiry|Which student is using meaningful inquiry?|Ava asks the new student, "What did you like at your old school?"~Ben asks, "Why are you here?"~Cy asks nothing|Meaningful Inquiry: understand others.
R|Meaningful Inquiry|Which one shows meaningful inquiry?|"When you say 'soon,' do you mean today or this week?"~"OK, whatever."~Guessing what they meant|Meaningful Inquiry: clarify.
R|Audience|Which one shows thinking about your audience?|Using simple words when you read to kindergartners~Using hard vocab words with kindergartners~Reading silently to them|Audience: match who's listening.
R|Audience|Which student is thinking about audience?|Lia writes "Dear Ms. Park" in her email to the teacher~Max writes "hey" in his email to the principal~Jo sends the teacher a meme|Audience: match the reader.
R|Audience|Which one shows audience awareness?|Adding pictures to your instructions for younger kids~Using tiny text for the whole school~Talking fast to new English learners|Audience: help them understand.
R|Audience|Which one shows thinking about audience?|Explaining a game's rules slower to someone who's never played~Explaining it the same way to everyone~Skipping the rules|Audience: background knowledge matters.
R|Clear Purpose|Which message has a clear purpose?|"Bake sale Friday at lunch. Bring $1 for a cookie!"~"There might be some kind of sale sometime."~A poster with ten different events|Clear Purpose: one clear message.
R|Clear Purpose|Which student shows clear purpose?|Kai starts with, "I'm asking for a later due date because..."~Ana talks for five minutes before saying what she wants~Tess never says what she wants|Clear Purpose: say why you're communicating.
R|Clear Purpose|Which one shows clear purpose?|A sign that says "Wet floor. Walk around."~A sign with a long story about the floor~No sign at all|Clear Purpose: the message fits the goal.
R|Clear Purpose|Which choice shows clear purpose?|Your speech ends with exactly what you want people to do~Your speech ends with "so yeah"~Your speech has no ending|Clear Purpose: know your goal.
U|Active Listening|Why is listening more than being quiet?|You have to show you're understanding, too~Being quiet is enough~Listening is only for teachers|Active Listening means engaging.
U|Active Listening|Why ask a follow-up question when someone shares?|It shows you care and helps you understand more~It's nosy~It changes the subject|Active Listening builds connection.
U|Active Listening|Why put your phone down when a friend is upset?|Full attention shows them they matter~Phones help you listen~It doesn't matter|Active Listening: be present.
U|Meaningful Inquiry|Why ask "Why do you think that?" in a disagreement?|It helps you understand their reasons~It wins the argument~It makes them mad|Meaningful Inquiry: understand perspectives.
U|Meaningful Inquiry|Why ask questions before giving advice?|So your advice fits what they really need~Advice is always right~Questions waste time|Meaningful Inquiry comes first.
U|Meaningful Inquiry|Why is "Can you say more?" a powerful question?|It invites the full story~It's lazy~It means you weren't listening|Inquiry deepens understanding.
U|Meaningful Inquiry|Why ask the teacher a question instead of guessing on the assignment?|Clarifying saves you from doing it wrong~Guessing is faster~Teachers don't like questions|Meaningful Inquiry: clarify.
U|Audience|Why would a speech to parents sound different from one to students?|Different audiences care about different things~It shouldn't be different~Parents don't listen|Audience shapes your message.
U|Audience|Why avoid inside jokes in a school-wide announcement?|Most of the audience won't get them~Inside jokes are always funny~Announcements should be secret|Audience: everyone should understand.
U|Audience|Why use examples your listeners know?|Familiar examples help them understand faster~Examples confuse people~Use only examples you like|Audience: connect to what they know.
U|Audience|Why check if your audience is following along?|You can slow down or explain again if they're lost~It doesn't matter if they follow~So you finish faster|Audience awareness during communication.
U|Clear Purpose|Why put the most important info first in a message?|People might not read to the end~It looks nicer~It doesn't matter|Clear Purpose: lead with the point.
U|Clear Purpose|Why know if you're trying to inform or persuade?|It changes what you say and how you say it~They're always the same~Purpose doesn't matter|Clear Purpose shapes language.
U|Clear Purpose|Why does a long message sometimes work worse than a short one?|Extra details can hide the main point~Long is always better~Short messages are rude|Clear Purpose: say what matters.
A|Active Listening|Your friend is telling you about their tryout and you're bored. What's the active-listening move?|Ask what the hardest part was and really listen~Change the subject~Look at your phone|Choose to engage.
A|Active Listening|Your little sister is upset about a broken toy. What's the best response?|"You really loved that toy. That's sad."~"It's just a toy."~"I'll buy you a better one."|!Fixing it is kind, but first show you heard her.
A|Active Listening|In a group meeting, everyone talks at once. What helps the most?|Suggest taking turns and repeating back each idea~Talk louder~Leave the meeting|Active Listening helps groups.
A|Meaningful Inquiry|A classmate says your idea "won't work." What's the meaningful-inquiry move?|"What part do you think won't work?"~"Yes it will."~Drop your idea|Ask to understand the concern.
A|Meaningful Inquiry|Your friend has been quiet all week. What's the best question?|"You've seemed quiet. Is everything OK?"~"Why are you being weird?"~Say nothing|A caring question opens the door.
A|Meaningful Inquiry|Your coach says, "Be more aggressive." You're not sure what that means. What do you ask?|"Can you show me what that looks like in a play?"~Nothing, just foul more~"Why are you yelling?"|!Guessing could lead to fouls. Clarify first.
A|Audience|You're explaining your science project to the principal. What's the best approach?|Speak clearly, explain terms, and keep it short~Use slang and jokes~Read every word of your notes|Match a formal audience.
A|Audience|You're making a video about recycling for 3rd graders. What's the best choice?|Short, colorful, with simple words and examples~Long, with charts and big words~A copy of a news report|Fit the audience's level.
A|Audience|Your group presentation is for a class that knows nothing about your topic. What do you add?|A quick intro to the basics before details~More technical words~Nothing, they'll figure it out|Audience: background knowledge.
A|Audience|You need to text your coach that you'll miss practice. Which message fits?|"Hi Coach, I'm sick today and can't make practice. Sorry!"~"cant come"~"lol not coming"|Respectful and clear for the audience.
A|Clear Purpose|You want your squad to sign up for the food drive. Which message works best?|"Sign up by Friday in Room 12. Each can = 1 point for our squad!"~"There's a food drive thing."~A paragraph about hunger with no sign-up info|Clear Purpose: what, when, why.
A|Clear Purpose|Your email to a teacher is three paragraphs and never asks your question. What's the fix?|Ask your question in the first sentence~Add another paragraph~Send it as is|Lead with the purpose.
A|Clear Purpose|You're making a poster for lost and found. What's most important?|A big, clear message about where to find lost items~A lot of art~Every rule of the school|Clear Purpose drives design.
A|Clear Purpose|You have one minute to pitch your club idea. What do you do?|Say what it is, why it matters, and how to join~Tell a long story first~Talk about other clubs|!Stories can hook people, but one minute needs the point.
`,
  fuel: `
R|Self-Awareness|Which one shows self-awareness?|"I focus better when I sit near the front."~"I don't know why I can't focus."~"Focus doesn't matter."|Self-Awareness: know what helps you.
R|Self-Awareness|Which student is self-aware?|Eli knows he gets cranky when he's hungry, so he packs a snack~Mo never notices why he's cranky~Ty blames everyone else|Self-Awareness: notice your patterns.
R|Self-Awareness|Which choice shows self-awareness?|"I'm good at listening, and I want to get better at speaking up."~"I'm bad at everything."~"I'm perfect already."|Self-Awareness: strengths and growth areas.
R|Emotional Regulation|Which one shows emotional regulation?|Counting to ten before answering when you're mad~Slamming your locker~Yelling at the first person you see|Emotional Regulation: a strategy for the moment.
R|Emotional Regulation|Which student is regulating emotions?|Ava takes a short walk when the game makes her frustrated~Ben throws his controller~Cy keeps playing angrier and angrier|Emotional Regulation: pause and reset.
R|Emotional Regulation|Which choice shows emotional regulation?|"I'm nervous, so I'll take slow breaths before my speech."~"I'm nervous, so I'll skip my speech."~"Nervous means I'll fail."|Emotional Regulation: name it and choose a strategy.
R|Emotional Regulation|Which example shows emotional regulation?|Writing down what's bugging you before you talk about it~Texting the angriest thing you can think of~Bottling it up forever|Emotional Regulation: healthy ways to handle feelings.
R|Physical Health & Safety|Which one is a healthy choice?|Filling your water bottle before gym class~Skipping lunch to play games~Staying up until 2 AM on a school night|Physical Health: fuel and rest.
R|Physical Health & Safety|Which student is making a safe choice?|Lia wears knee pads at the skate park~Max skates down the stairs with no helmet~Jo skates in the street at night|Safety: protect yourself.
R|Physical Health & Safety|Which one shows physical health?|Stretching before you run the mile~Running with no warm-up and a cramp~Skipping gym because it's hard|Physical Health: care for your body.
R|Goal Setting & Management|Which one shows goal setting?|"I'll read 20 pages a night to finish by Friday."~"I'll read someday."~"Reading goals are pointless."|Goal Setting: a clear, doable plan.
R|Goal Setting & Management|Which student is managing a goal?|Nia checks her chart every Sunday and adjusts her plan~Sam sets a goal and forgets it~Tess sets ten goals at once|Goal Management: monitor and adjust.
R|Goal Setting & Management|Which choice shows goal setting?|Breaking a big project into small steps with dates~Doing it all the night before~Waiting to see what happens|Goal Setting: plan the steps.
R|Goal Setting & Management|Which one shows goal management?|You're behind on your goal, so you change the plan to catch up~You give up after one bad week~You pretend you're on track|Goal Management: adjust when needed.
U|Self-Awareness|Why does knowing your triggers help?|You can plan ahead for the moments that are hard for you~Triggers don't matter~So you can avoid everything|Self-Awareness guides choices.
U|Self-Awareness|Why ask yourself, "How am I feeling right now?"|Noticing your feelings helps you choose what to do next~It's a waste of time~Feelings never change|Self-Awareness: check in with yourself.
U|Self-Awareness|Why is knowing how you learn best useful?|You can study in the way that works for you~Everyone learns the same way~It isn't useful|Self-Awareness: know your preferences.
U|Self-Awareness|Why reflect on what you did well this week?|It shows your strengths so you can use them more~It's bragging~Only mistakes matter|Self-Awareness includes strengths.
U|Emotional Regulation|Why use a calming strategy before responding when you're upset?|It helps you respond in a way you won't regret~It's fake~It makes the feeling worse|Emotional Regulation: respond, don't react.
U|Emotional Regulation|Why is it OK to feel angry but not OK to hurt someone?|Feelings are normal, but actions have consequences~Anger is never OK~Hurting is OK if you're angry|Regulation manages actions, not feelings away.
U|Emotional Regulation|Why have more than one calming strategy?|Different moments need different tools~One is always enough~Strategies don't work|Emotional Regulation: a toolbox.
U|Physical Health & Safety|Why does water help you during the school day?|Staying hydrated helps your focus and energy~Water only matters in summer~It makes you sleepy|Physical Health affects learning.
U|Physical Health & Safety|Why think before trying a dare?|Some dares risk real harm to you or others~Dares are always harmless~Thinking ruins the fun|Safety: evaluate risk.
U|Physical Health & Safety|Why does moving your body help your brain?|Exercise boosts mood, focus, and energy~It only helps athletes~It makes you tired for days|Physical health supports learning.
U|Goal Setting & Management|Why make a goal specific, like "20 minutes a day"?|You know exactly what to do and can track it~Specific goals are harder~Vague goals work better|Goal Setting: specific plans.
U|Goal Setting & Management|Why break a big goal into small steps?|Small steps feel doable and add up~Big goals should be done all at once~Small steps waste time|Goal Setting: plan the steps.
U|Goal Setting & Management|Why change your plan when it isn't working?|A new plan can still get you to the goal~Changing means you failed~Plans should never change|Goal Management: adjust.
U|Goal Setting & Management|Why celebrate small wins on the way to a goal?|It keeps you motivated to keep going~It's silly~Only the final goal counts|Goal Management: notice progress.
A|Self-Awareness|You always rush your math and make silly mistakes. What's a self-aware move?|Notice the pattern and check your work before turning it in~Blame the test~Decide you're bad at math|Self-Awareness: notice and plan.
A|Self-Awareness|Your friends want you to join the debate team, but you'd rather do art club. What's the self-aware choice?|Pick the club that fits what you enjoy and want to grow in~Join debate to fit in~Join neither|!Fitting in matters, but choices should fit you.
A|Self-Awareness|You feel stressed every Sunday night. What's a self-aware next step?|Notice what's stressing you and plan your week earlier~Ignore it~Stay up late to forget it|Self-Awareness leads to planning.
A|Self-Awareness|You got feedback that you interrupt a lot. You didn't notice. What's the self-aware move?|Pay attention to it this week and try waiting your turn~Say you never interrupt~Stop talking completely|Self-Awareness can grow from feedback.
A|Emotional Regulation|Your sibling took your charger again and you're furious. What's the best first step?|Take a breath, then calmly ask for it back~Grab their phone in revenge~Yell until a parent comes|Pick a strategy before you act.
A|Emotional Regulation|You get a bad grade and feel like crying in class. What's a good strategy?|Ask to step out for a minute, breathe, then come back~Rip up the paper~Pretend you're fine and explode later|!Hiding it can build up. Taking a short break is healthy.
A|Emotional Regulation|A teammate yells at you after a mistake in the game. What's the best response?|Stay calm, say "I got it," and focus on the next play~Yell back~Quit the game|Respond, don't react.
A|Physical Health & Safety|Friends are riding bikes to the store, and you forgot your helmet. What's the safe move?|Borrow a helmet or walk instead~Ride without one, it's close~Ride on the sidewalk fast|Safety even on short trips.
A|Physical Health & Safety|You're tired every day in first period. What's a healthy fix to try?|Go to bed earlier and put your phone away at night~Drink energy drinks every morning~Sleep in class|!Energy drinks feel like a fix but hurt sleep more.
A|Physical Health & Safety|Someone at a party offers you a pill they say is "safe." What do you do?|Say no and tell a trusted adult~Take half to be careful~Take it if everyone else does|Never take pills from someone else.
A|Goal Setting & Management|You want to make the honor roll. What's a strong goal plan?|Set study time each night and check grades every Friday~Hope your grades go up~Study only before finals|Goal Setting: plan and monitor.
A|Goal Setting & Management|Your goal was 3 practice sessions a week, but you've done 1 for two weeks. What now?|Look at what's getting in the way and set a doable plan~Quit the goal~Promise to do 10 next week|!Huge promises often fail. Adjust to something doable.
A|Goal Setting & Management|You want to save $50 for a game. What's the best plan?|Save a set amount each week and track it~Spend it and hope to save later~Ask for it all at once|Goal Setting: steps and tracking.
A|Goal Setting & Management|You hit your goal of running a mile without stopping. What's next?|Celebrate, then set a new goal, like a faster time~Stop running since you're done~Set a goal to run 26 miles tomorrow|Goal Management: build on success.
`,
  storm: `
R|Perseverance|Which one shows perseverance?|Your model bridge collapses, so you rebuild it stronger~You leave the pieces on the floor~You say bridges are dumb|Perseverance: rebound from setbacks.
R|Perseverance|Which student is persevering?|Mia misses the bus, walks, and still makes it to the game~Ty goes back to bed~Al blames the bus all day|Perseverance: respond positively to the unexpected.
R|Dedication|Which one shows dedication?|Practicing your free throws every day after school~Practicing once before the big game~Never practicing|Dedication: consistent work toward a goal.
R|Dedication|Which student shows dedication?|Kai writes in his journal every night to become a better writer~Lu writes only when it's assigned~Bo quits after one entry|Dedication: steady effort over time.
R|Dedication|Which choice shows dedication?|Showing up to every rehearsal, even the boring ones~Only going when it's fun~Skipping when it rains|Dedication: determination.
R|Reflection|Which one shows reflection?|After losing, you ask, "What can I practice for next time?"~After losing, you storm off~After losing, you blame the ref|Reflection: use challenges to improve.
R|Reflection|Which student is reflecting?|Ava reads her coach's notes and picks one thing to fix~Ben throws the notes away~Cy says the notes are wrong|Reflection: feedback as an opportunity.
R|Reflection|Which choice shows reflection?|Writing down what you learned from a hard week~Forgetting the week as fast as you can~Complaining about it to everyone|Reflection: learn from challenges.
U|Perseverance|Why does getting back up after a fall matter more than never falling?|Everyone falls, and bouncing back is how you keep going~Falling means you're bad~It doesn't matter|Perseverance: rebound.
U|Perseverance|Why does a positive response help after something goes wrong?|It helps you find the next step instead of getting stuck~It makes the problem disappear~It's just pretending|Respond positively to the unexpected.
U|Dedication|Why does showing up every day matter for a big goal?|Small efforts add up over time~Only big efforts count~It doesn't matter|Dedication: consistency.
U|Dedication|Why does a goal sometimes need courage?|Big goals mean trying things that feel scary~Goals are never scary~Courage is only for heroes|Dedication: courage and determination.
U|Dedication|Why keep going on a goal even when it's boring?|Boring parts are part of the path to the goal~Boring means quit~Goals should always be fun|Dedication through the hard parts.
U|Reflection|Why look back at a loss instead of forgetting it?|It shows you what to change next time~It just makes you sad~Losses teach nothing|Reflection turns challenges into lessons.
U|Reflection|Why is "What can I control?" a good reflection question?|It focuses you on what you can actually change~It isn't, nothing is controllable~It's an excuse|Reflection leads to action.
U|Reflection|Why does feedback after a setback help you grow?|It points to exactly what to work on~It just hurts feelings~Feedback is for winners only|Reflection: feedback as opportunity.
A|Perseverance|Your science fair board gets wet in the rain on the way to school. What's the gritty move?|Dry what you can, redo key parts on paper, and present anyway~Go home~Blame the weather and skip it|Respond positively to the unexpected.
A|Perseverance|You didn't get the part you wanted in the play. What shows perseverance?|Take the part you got and give it your best~Quit the play~Complain to everyone in the cast|!Being disappointed is OK. Quitting skips the growth.
A|Dedication|You signed up to run a 5K, but training is getting hard. What's the dedicated move?|Stick to a plan with easier days mixed in~Quit training~Run as fast as you can every day|Dedication with smart pacing.
A|Dedication|You want to get better at drawing, but you only draw when you're in the mood. What's the change?|Draw for 10 minutes every day, mood or not~Wait for the mood~Buy better pencils|Dedication: consistency beats mood.
A|Dedication|Your team has early practice, and your friends make fun of you for going. What do you do?|Keep going because the goal matters to you~Skip practice to fit in~Quit the team|Dedication takes courage.
A|Reflection|Your project got a lower grade than you expected. What's the best reflection?|Read the rubric and comments to see where points were lost~Decide the teacher hates you~Stop trying on projects|Reflection: find the lesson.
A|Reflection|You keep losing the same video game level. What's a reflective move?|Notice where you lose and try a different strategy there~Play the same way 50 more times~Quit the game forever|!Repeating the same thing isn't grit. Reflect and adjust.
A|Reflection|You had a rough first quarter. What's the best reflection before second quarter?|Pick two habits that hurt you and plan to change them~Hope second quarter is easier~Decide this year is lost|Reflection leads to a plan.
`,
  shifting: `
R|Perspectives|Which one shows looking for perspectives?|Asking your friend why they're upset before reacting~Assuming you know why~Getting upset back|Perspectives: understand before reacting.
R|Perspectives|Which student is looking at other perspectives?|Ana thinks about how the new student might feel~Ben thinks only about himself~Cy ignores the new student|Perspectives: see other points of view.
R|Perspectives|Which one shows perspective-taking?|Asking why the schedule changed before complaining~Complaining right away~Refusing to follow the new schedule|Perspectives: understand the situation.
R|Adjustments|Which one shows an adjustment?|Your soccer game moves to Saturday, so you change your plans~You skip the game since it moved~You complain all week|Adjustments: change plans to fit.
R|Adjustments|Which student is adjusting?|Mia switches to a new study spot when the library closes~Leo stops studying~Zoe waits for the library|Adjustments: new context, new actions.
R|Frame of Mind|Which one shows a solution-focused frame of mind?|"The gym is closed, so let's play outside."~"Now the day is ruined."~"Why does this always happen?"|Frame of Mind: look for solutions.
R|Frame of Mind|Which student has a solution-focused frame of mind?|Eli says, "New teacher? I'll give it a chance."~Kai says, "This class will be terrible."~Rae says nothing and sulks|Frame of Mind: stay open when things change.
R|Frame of Mind|Which one shows a positive frame of mind?|"Plan A didn't work. What's plan B?"~"Nothing ever works."~"I give up."|Frame of Mind: keep moving forward.
U|Perspectives|Why try to see a problem from someone else's side?|You might find a solution that works for everyone~Their side doesn't matter~It means you're wrong|Perspectives open up options.
U|Perspectives|Why ask questions when something changes suddenly?|Understanding why helps you know how to respond~Questions are rude~Changes don't have reasons|Perspectives: seek to understand.
U|Adjustments|Why change your strategy when the old one stops working?|A new approach can still reach your goal~Changing means quitting~Old strategies always work|Adjustments: change actions to fit.
U|Adjustments|Why can adjusting your goal be smart, not weak?|A new goal can fit new circumstances and keep you going~Goals should never change~Adjusting is giving up|Adjustments: change objectives.
U|Adjustments|Why practice being flexible with small changes?|It makes bigger changes easier to handle~Small changes don't matter~Flexibility can't be practiced|Adjustments get easier with practice.
U|Frame of Mind|Why does your attitude matter when plans change?|It decides whether you find a solution or get stuck~Attitude doesn't matter~Plans never change|Frame of Mind shapes what happens next.
U|Frame of Mind|Why say "What can I do now?" instead of "Why me?"|It turns your focus to action~It ignores feelings~They mean the same thing|Frame of Mind: solution-focused.
U|Frame of Mind|Why might a change turn out to be good?|Changes can bring new chances you didn't expect~Changes are always bad~It never happens|Frame of Mind: stay open.
A|Perspectives|Your teacher suddenly changes the project due date to earlier. What's the best first step?|Ask why it changed and what options there are~Complain to the class~Refuse to finish|Understand before reacting.
A|Perspectives|Your friend cancels plans last minute. You're annoyed. What's the adaptable move?|Ask if everything is OK before getting mad~Cancel on them next time~Post about it|!Being annoyed is normal. Understanding first is adaptable.
A|Perspectives|A new student does things differently in your group. What's the best move?|Ask how they did it at their old school~Tell them that's wrong~Leave them out|Perspectives: learn other ways.
A|Adjustments|Your phone dies and you can't look up the bus schedule. What do you do?|Ask someone nearby or check the posted sign~Wait and hope~Go home|Adjust actions to the situation.
A|Adjustments|Your favorite lunch spot is taken. What's the flexible move?|Find a new spot and maybe meet new people~Stand there until they leave~Skip lunch|Adjustments: change contexts.
A|Frame of Mind|Your team's best player is out sick for the big game. What's the best mindset?|"Everyone steps up. Let's play our best."~"We're going to lose."~"Let's forfeit."|Solution-focused attitude.
A|Frame of Mind|It's your birthday and it's raining, so the pool party is off. What's the best response?|"Let's do a movie and pizza party inside."~"My birthday is ruined."~"I'm not celebrating."|Frame of Mind: find plan B.
A|Frame of Mind|You were put in a group with people you don't know. What's the best mindset?|"New people, new ideas. Let's go."~"This group will fail."~"I'll do the minimum."|!It's OK to feel unsure. Choosing a solution-focused mindset helps.
`,
  firewall: `
R|Safe Practices|"Click here to see who viewed your profile!" from an account you don't know|0|Strange links can steal your info. Block.
R|Safe Practices|A game asks you to type your home address to "claim a prize."|0|Never share your address for a prize. Block.
R|Safe Practices|Your school sends a reminder to update your password through the school portal you always use.|3|The real school portal is trusted. Allow.
R|Respectful Language|A comment says: "Only losers like that band."|1|Insults aren't opinions. Flag it.
R|Respectful Language|A classmate posts: "Proud of our squad today!"|3|Kind and positive. Allow.
R|Reviews Content|"Scientists say chocolate cures homework stress!" from a site you've never heard of|2|Big claims need checking. Check it.
R|Reviews Content|A screenshot of a "text from the principal" saying school starts at noon.|2|Screenshots can be faked. Check it.
R|Reviews Content|The school's official page posts the snow-day announcement.|3|An official source. Allow.
U|Safe Practices|Why use a passphrase like "PurpleTacoMountain42" instead of "123456"?|Longer, unusual passwords are much harder to guess~Short ones are easier to remember, so they're safer~Passwords don't matter|Safe Practices: strong passwords.
U|Safe Practices|Why check app permissions before installing?|Apps can ask for more of your info than they need~Permissions don't matter~All apps are safe|Safe Practices: manage what you share.
U|Respectful Language|Why might a joke online hurt more than in person?|People can't see your face or tone, and it can be shared~Online jokes never hurt~Everyone knows when you're joking|Respectful Language: tone gets lost online.
U|Respectful Language|Why is it better to talk in person when you're upset with a friend?|Tone and feelings come through better face to face~Texting is always better~It doesn't matter|Respectful Language: pick the right place.
U|Respectful Language|Why does "everyone was saying it" not make a mean post OK?|You're still responsible for what you post~It makes it OK~Only the first person is responsible|Respectful Language: own your words.
U|Reviews Content|Why look at the date on a news story before sharing it?|Old news can be shared as if it's new~Dates don't matter~New stories are always fake|Reviews Content: check if it's current.
U|Reviews Content|Why check more than one source for a big claim?|If trusted sources agree, it's more likely true~One source is always enough~More sources means more confusion|Reviews Content: compare sources.
U|Reviews Content|Why think before posting a photo of a friend?|They might not want it shared, and it lasts~Friends never mind~Photos disappear quickly|Reviews Content: think about who's affected.
A|Safe Practices|A "friend" you only know online asks for a photo of you in your school uniform.|0|!It sounds harmless, but it shows your school. Block and tell an adult.
A|Safe Practices|A quiz says, "Find your celebrity twin! Enter your full name, birthday, and school."|0|!It looks like fun, but it's collecting personal info. Block.
A|Safe Practices|Your teacher shares a link to the class quiz in the class page you always use.|3|A trusted source you know. Allow.
A|Respectful Language|In a game chat, someone keeps calling a player "trash" after every round.|1|Repeated insults are bullying. Flag or report it.
A|Respectful Language|A friend posts: "Not sure I agree, but I respect your take."|3|Respectful disagreement. Allow.
A|Respectful Language|"Who else thinks Jordan's drawing is ugly? 😂"|1|!The emoji doesn't make it kind. Flag it.
A|Reviews Content|A post says a celebrity is visiting your school tomorrow, from an account named "Totally Real News."|2|Check a real source before believing or sharing.
A|Reviews Content|A video shows a "dangerous challenge" everyone at school is supposedly doing.|2|!Scary viral trends are often exaggerated. Check before sharing, and tell an adult if it's dangerous.
`,
};

// file-stamp (tools/stamp-files.js): lets Admin › System tell whether this file is the newest one
var FILE_STAMP_71_TraitCards = '';

// file-stamp (tools/stamp-files.js): lets Admin › System tell whether this file is the newest one
var FILE_STAMP_71_TraitCards = 'c6b63c9d40';
