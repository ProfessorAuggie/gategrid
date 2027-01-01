// Each topic starts with answer choices for its lesson's recall prompt.
// New rows use prompt | correct choice | two distractors | explanation.
// Subject quiz items fill the remaining places. Keep question order stable for saved attempts.
const drillBank = {
  '00': [
    '15|30|12',
    'How many subsets of a five-element set contain one particular element?|16|10|32|Fix that element in the subset. Each of the four others is either in or out, giving 2⁴ choices.'
  ],
  '01': [
    '3 and 7|0 and 10|1 and 21',
    'A 3 × 3 matrix has two identical rows. What is its determinant?|0|1|3|Exchanging the identical rows must negate the determinant but leaves the matrix unchanged. The determinant must be zero.'
  ],
  '02': [
    'x = 3|x = 2|x = −3',
    'What is the derivative of x³ − 2x at x = 2?|10|6|12|Differentiate first to get 3x² − 2. At 2 this is 12 − 2 = 10.',
    'What is the integral of 2x from 1 to 3?|8|4|9|An antiderivative is x². Subtract the lower endpoint value from the upper one to get 9 − 1.'
  ],
  '03': [
    '1/6|1/12|1/36',
    'A fair die is rolled twice independently. What is the probability of at least one six?|11/36|1/3|1/36|The probability of no six is (5/6)². Subtract 25/36 from 1.'
  ],
  '10': [
    'A|B|A + B',
    'Which expression equals (XY + Z)′ in Boolean algebra?|(X′ + Y′)Z′|X′Y′ + Z′|X′ + Y′ + Z′|Complementing OR gives AND of the complements. Complementing XY then gives X′ + Y′.'
  ],
  '11': [
    'Two literals|Four literals|One literal',
    'A 4-variable K-map has eight adjacent ones in a single rectangle and zeros elsewhere. How many literals remain in the minimal product term?|1|2|3|Eight cells allow three variables to change. Only one of the four stays fixed.',
    'Can the leftmost and rightmost cells of a row in a 4 × 4 Gray-coded K-map form a pair?|Yes, they wrap around|Only if the middle cells are 1|No, they are never adjacent|The first and last Gray codes differ in one bit. Two ones at these endpoints can be paired.'
  ],
  '12': [
    'Sum by XOR, carry by AND|Sum by OR, carry by XOR|Sum by AND, carry by OR',
    'A full adder receives 1, 1 and carry-in 1. What are the sum bit and carry-out?|1 and 1|0 and 1|1 and 0|The total is three, written 11 in binary. The low bit gives the sum and the high bit the carry.'
  ],
  '13': [
    '4|3|10',
    'A T flip-flop starts at 0 and T stays at 1 for five active edges. What is the final output?|1|0|Undefined|Each active edge toggles the output. Five toggles reverse the initial state.',
    'How many distinct states does an ideal 5-bit binary up-counter visit before repeating?|32|31|5|Five bits encode values 0 through 31, inclusive.'
  ],
  '14': [
    '−10|−9|246',
    'Which is the 4-bit two’s complement encoding of −5?|1011|1010|1101|Invert 0101 to obtain 1010 and add one.'
  ],
  '20': [
    '412|388|4,800',
    'A 32-bit instruction has a 6-bit opcode and two 5-bit register fields. How many bits remain for an immediate?|16|21|11|The opcode and registers consume 6 + 5 + 5 = 16 bits. That leaves 16 bits.',
    'An instruction contains its operand value directly. What is the addressing mode?|Immediate|Register indirect|Indexed|The value comes from the instruction itself. No separate data address is needed.'
  ],
  '21': [
    'Microprogrammed|Hardwired only|A cache controller',
    'A 4-bit ALU adds 1111 and 0001. What are the low four bits and carry-out?|0000 and 1|0000 and 0|1111 and 1|Unsigned 15 + 1 = 16, represented as 10000. The high bit is the carry.',
    'A control store has 256 words of 40 bits each. What is its capacity in bytes?|1,280|10,240|1,024|There are 10,240 bits in all. Divide by eight to convert to bytes.'
  ],
  '22': ['13|10|14'],
  '23': [
    'Line 5, counting from 0|Line 2, counting from 0|Line 13, counting from 0',
    'A 16 KiB cache uses 64-byte blocks and four ways. How many sets does it have?|64|256|16|The cache holds 16,384 ÷ 64 = 256 blocks. Four blocks per set gives 64 sets.'
  ],
  '24': [
    'No, setup and completion may involve the CPU|Yes, including setup|No, the CPU must copy every byte',
    'A device sends 8 MiB/s and interrupts the CPU once per 4 KiB transferred. How many interrupts occur per second?|2,048|8,192|32|Convert 8 MiB to 8,192 KiB. Each group of 4 KiB triggers one interrupt.',
    'What does a CPU repeatedly check during programmed I/O polling?|Device status register|Page table root|Instruction cache tag|Polling reads the device status until the ready indication changes.'
  ],
  '30': [
    '*(a + i)|*a + i|a + *i',
    'In C, what does 17 / 5 evaluate to when both operands are int?|3|3.4|4|Integer division truncates toward zero. The remainder here is 2.',
    'An int array a has 12 elements. In its declaring scope, what does sizeof a / sizeof a[0] yield?|12|Size of a pointer|11|Here sizeof a is the size of the whole array. Dividing by one element’s size gives its length.'
  ],
  '31': [
    '5|4|6',
    'A function makes two calls on n − 1 when n is positive and none at zero. How many calls including the first occur for n = 3?|15|8|7|The call tree has 1 + 2 + 4 + 8 nodes. The eight base calls count too.',
    'Given f(0) = 0 and f(n) = f(n − 1) + 2n, what is f(4)?|20|16|10|Add 2, 4, 6 and 8 to the starting value zero.'
  ],
  '32': [
    'Finding the tail may require traversing the list|All earlier nodes must move|A new head must be allocated for each node',
    'A zero-based array begins at byte address 1000 and each element uses 4 bytes. Where does element 7 start?|1028|1024|1032|Index 7 is seven element widths from the base. Add 7 × 4 bytes.',
    'In a singly linked list with a head pointer, what is the time to insert one already allocated node at the front?|Θ(1)|Θ(log n)|Θ(n)|Set the new node’s next pointer to the old head and update the head. Neither step traverses the list.'
  ],
  '33': [
    '7|9|3',
    'A stack starts empty. Push 4, push 6, pop, push 8, pop, pop. What is the sequence of popped values?|6, 8, 4|4, 6, 8|8, 6, 4|The first pop removes 6. The next two remove 8 and then the original 4.'
  ],
  '34': ['9 and 10|8 and 9|10 and 11'],
  '35': [
    '24|12|144',
    'A simple undirected graph has 8 vertices. What is the maximum possible degree of a vertex?|7|8|28|Each of the seven other vertices can supply at most one incident edge. Loops are excluded.',
    'How many entries are in the full adjacency matrix for 9 vertices?|81|36|18|There is one row and one column for every vertex, giving 9 × 9 entries.'
  ],
  '40': [
    'Θ(n log n)|Θ(n²)|Θ(log n)',
    'An algorithm takes 3n² + 100n + 7 operations. What is the tight asymptotic bound?|Θ(n²)|Θ(n³)|Θ(n log n)|The quadratic term dominates as n grows. Constant multipliers do not affect a tight order bound.',
    'What is the tight order of 1 + 2 + 4 + … + n when n is a power of two?|Θ(n)|Θ(n log n)|Θ(log n)|The geometric series sums to 2n − 1, so the total grows linearly.'
  ],
  '41': [
    '1.5|2/3|10',
    'Worst-case binary search on a sorted array of 31 distinct keys visits at most how many middle positions?|5|4|6|The longest sequence of nonempty subarrays has sizes 31, 15, 7, 3 and 1.'
  ],
  '42': [
    '2n − 1|n log₂ n|n + 1',
    'What is the tight bound for T(n) = 2T(n/2) + n, with constant base cost?|Θ(n log n)|Θ(n²)|Θ(n)|The total work at each internal level is n and there are log₂ n levels for powers of two.',
    'Two sorted lists have lengths 4 and 6. How many key comparisons can a standard two-way merge need in the worst case?|9|10|6|Both lists can stay nonempty until nine elements have been emitted. The remaining element is copied without comparison.'
  ],
  '43': [
    '4 + 1 + 1 uses more coins than 3 + 3|Greedy cannot reach 6|4 + 1 + 1 is optimal',
    'To maximise the number of non-overlapping, unweighted intervals, which greedy choice is safe first?|Earliest finish|Shortest duration|Latest finish|An earliest-finishing interval can replace the first interval in an optimal schedule without displacing any later one.',
    'Which two frequencies does Huffman coding combine first for weights 3, 5, 8 and 12?|3 and 5|8 and 12|3 and 12|Huffman’s algorithm repeatedly joins the two smallest remaining weights.'
  ],
  '44': [
    '5|4|8',
    'What is the length of a longest common subsequence of ABCD and ACBD?|3|2|4|ACD occurs in both strings. Length four would require the two strings to be identical.',
    'In 0/1 knapsack, capacity is 5. Items have (weight, value) pairs (2, 3), (3, 5), (5, 7). What is the best value?|8|7|10|Taking the first two items fills the capacity and gives 3 + 5. The last item alone gives 7.'
  ],
  '45': ['5|8|11'],
  '50': ['2|1|No finite number'],
  '51': [
    'S → aSb or ε|S → aS or Sb or ε|S → abS or ε',
    'Which structure lets a pushdown automaton remember unmatched opening brackets?|A stack|Only a fixed set of states|A single Boolean flag|Push on each opening bracket and pop its matching closer. The stack can grow with the input.'
  ],
  '52': [
    'The pumpable part must contain only a symbols|Every split puts equal numbers of a and b in the pumpable part|The word is shorter than p',
    'In the pumping lemma for regular languages, w = xyz. Which part must be nonempty and repeatable?|y|x|z|The lemma requires length(y) ≥ 1 and permits any nonnegative number of repetitions of y.',
    'To disprove regularity with the pumping lemma, after choosing a suitable word, which valid splits must you rule out?|Every valid split|Just one chosen split|Only splits with a single-symbol middle|The lemma guarantees the existence of a working split. A counterargument must defeat every permitted split.'
  ],
  '53': [
    'No, this is undecidable|Yes, with a fixed timeout|Yes, by always waiting for an answer',
    'What must a Turing machine that decides a language do on every input?|Halt with an accept or reject result|Halt only on members|Always reach the leftmost cell again|A recognizer may loop on a nonmember. A decider must finish for every string.',
    'If a language is decidable, what follows for its complement?|It is decidable|It is necessarily finite|It is undecidable|Swap accept and reject in the decider. It still halts on all inputs.'
  ],
  '60': [
    '6|5|7',
    'A lexer uses longest match with tokens = and ==. How many tokens does == produce?|1|2|0|Both rules match at the start. The two-character token consumes the longer prefix.'
  ],
  '61': [
    'The same rule can be called again without consuming input|It forces a lexical error|The parser reaches the end too soon',
    'For S → aB or bC, which lookahead set is FIRST(S)?|{a, b}|{B, C}|{a, b, ε}|Both alternatives start with a terminal. Neither alternative can produce the empty string.'
  ],
  '62': [
    'The parent adds the child values to get 7|Only the last child contributes 5|The value must be the text 25',
    'In an S-attributed syntax-directed definition, which attributes are permitted?|Only synthesized|Only inherited|Only global variables|S-attributed definitions compute attributes from child values, which suits bottom-up evaluation.',
    'What is the postfix form of a + b × c under usual precedence?|a b c × +|a b + c ×|+ a × b c|Emit the product of b and c before the outer addition. An operator follows its operands in postfix notation.'
  ],
  '63': [
    'Each call needs its own live local state|The program text must be copied|Each call needs its own compiler',
    'What does a dynamic link in a conventional activation record point to?|The calling activation record|The first global variable|The next instruction in the callee|The dynamic link follows the run-time chain of callers. The return address stores the continuation.',
    'What lifetime does an automatic local variable in C normally have?|Until execution leaves its block|Until program termination|Until the next function call begins|An automatic object belongs to its current block invocation and ceases to exist when that invocation ends.'
  ],
  '64': [
    'Propagate x and fold to y = 7|Delete y even if it is later used|Replace y by 4',
    'For t = a + b followed by u = a + b, with unchanged ordinary integers, which optimisation can reuse t?|Common subexpression elimination|Loop unrolling|Left factoring|The second expression computes the same value as the first. The compiler can assign u from t.'
  ],
  '70': [
    'Yes, they share the process address space|No, each has a separate heap|Only if both use the same stack',
    'Which resource normally belongs to a particular thread within a process?|Its call stack|The executable code|The process heap|Each thread needs independent call frames. The code and heap are normally shared.',
    'A CPU-bound process loses its CPU when its time slice expires. If it can still run, which state does it enter?|Ready|Blocked on I/O|Terminated|Preemption returns the process to the ready queue because it can resume when selected.'
  ],
  '71': [
    '8/3 time units|4 time units|6 time units',
    'Jobs A and B arrive together in that queue order and need 5 and 2 CPU units. With round robin quantum 2 and no overhead, when does B finish?|Time 4|Time 2|Time 7|A runs from 0 to 2. B runs from 2 to 4 and finishes in its first slice.'
  ],
  '72': [
    'Both read 0 before either writes 1|Each completes its entire increment in turn|Both increments are atomic',
    'A counting semaphore starts at 4. After three successful waits and one signal, with nobody blocked, what is its value?|2|0|4|Each wait consumes a permit and the signal returns one. Compute 4 − 3 + 1.',
    'Which property prevents two processes from being in the same protected critical section at once?|Mutual exclusion|Bounded waiting|Preemption|Mutual exclusion admits at most one process to the protected section at a time.'
  ],
  '73': [
    'Only guaranteed for single-instance resource types|Yes, for every resource count|Never, even with a single instance per type',
    'What does a safe state in the banker’s algorithm guarantee?|A completion sequence exists for all processes|Every outstanding request can be granted immediately|All processes can run simultaneously|A safe sequence allows each process to meet its remaining claim using available units and releases from earlier processes.'
  ],
  '74': [
    '2²⁰|2¹²|2³²',
    'Three initially empty page frames use FIFO. How many faults occur for 1, 2, 3, 1, 4, 1?|5|4|6|The first three references miss. The hit on 1 leaves FIFO order unchanged. Loading 4 evicts 1, so the final 1 also misses.'
  ],
  '75': [
    '3|2|4',
    'A file uses eight direct pointers to 4 KiB blocks. How much data can it address without indirect blocks?|32 KiB|8 KiB|64 KiB|Each pointer reaches one block. Eight blocks hold 8 × 4 KiB.',
    'A 4 KiB indirect block holds only 4-byte block addresses. How many addresses fit?|1,024|4,096|256|Divide the 4,096 bytes available by four bytes per address.'
  ],
  '80': [
    'Use a linking enrolment table with both keys|Store just one course key per student|Store just one student key per course',
    'What property distinguishes a candidate key from a general superkey?|No attribute can be dropped while retaining uniqueness|It must have exactly one attribute|It must be numeric|A candidate key is a minimal superkey. Every proper subset fails to identify all tuples uniquely.',
    'An entity has a multivalued phone attribute. Which relational design supports any number of phone numbers per entity?|A separate relation of entity IDs and phone numbers|A single numeric phone field in the entity row|Exactly two fixed phone columns|The separate relation can store a new tuple for each additional phone number.'
  ],
  '81': [
    '2|3|1',
    'Relations R and S have 4 and 7 rows. How many rows does R × S contain?|28|11|7|The Cartesian product pairs each row of R with each row of S.',
    'Which relational algebra operation keeps only tuples that satisfy a predicate?|Selection|Projection|Cartesian product|Selection filters rows by a condition. Projection chooses attributes.'
  ],
  '82': ['The comparison evaluates to unknown|NULL is always the number zero|WHERE cannot reference columns'],
  '83': [
    'B is not a superkey|C must determine B|Every dependency violates BCNF',
    'For R(A, B, C, D) with A → B, B → C and C → D, what is the closure of A?|{A, B, C, D}|{A, B}|{B, C, D}|Start with A itself and apply the three dependencies in order.',
    'R(A, B, C) has only AB → C and C → B as its given dependencies. Which pair consists of candidate keys?|AB and AC|B and C|AB and BC|Both AB and AC determine all attributes. A cannot be derived, so it must appear in every key. Neither B nor C alone suffices.'
  ],
  '84': [
    'Follow linked leaves after the first lookup|Read only the root for every range|Hash each endpoint to one shared bucket',
    'A dense index stores one 12-byte entry per row for 1,000 rows. Ignoring overhead, how many 1,200-byte blocks hold the entries?|10|12|100|Each block holds 100 entries. Ten blocks cover 1,000 rows.',
    'Which access method is usually a good fit for equality lookups without a need for sorted traversal?|Hash index|Unordered full scan for each lookup|External merge sort for each lookup|Hashing routes the requested key to a bucket directly under a well-distributed hash function.'
  ],
  '85': [
    'T1 then T2|T2 then T1|No serial order works',
    'Two operations from different transactions access the same data item. Which pair does not conflict?|Read and read|Read and write|Write and write|A conflict requires at least one write. Two reads leave the value unchanged.'
  ],
  '90': [
    '1 ms|8 ms|0.125 ms',
    'A signal travels 600 km at 200,000 km/s. What is the one-way propagation delay?|3 ms|30 ms|0.3 ms|Distance divided by speed is 600 ÷ 200,000 seconds, or 0.003 s.',
    'Which network device typically forwards packets using destination IP prefixes?|Router|Layer 1 repeater|Ethernet hub|A router uses a routing table and longest-prefix matching to select the next hop.'
  ],
  '91': [
    'No, parity is unchanged|Yes, every pair of flips is detected|Only if the two flipped bits were equal',
    'For an even-parity code, what parity bit should be appended to 10110?|1|0|Either bit works|There are three ones. Appending a one makes the total even.',
    'An Ethernet switch receives a frame. Which address does it associate with the incoming port while learning?|Source MAC|Destination MAC|Destination IP|The source MAC indicates which device can be reached through the ingress port.'
  ],
  '92': [
    'Link state|Distance vector|Static default routing',
    'A routing table matches a destination with /8, /16 and /24 prefixes. Which matching prefix wins under longest-prefix routing?|/24|/16|/8|The /24 entry matches the most high-order bits and is the most specific route.',
    'A router can reach D through A for link cost 2 plus distance 7, or through B for 4 plus 3. Which route has the lower cost?|Via B, cost 7|Via A, cost 9|Both cost 7|Add the local link cost to each neighbour’s distance. The smaller total is 4 + 3.'
  ],
  '93': ['185|1,480|187'],
  '94': [
    '8 KiB|12 KiB|20 KiB',
    'A TCP data segment starts at sequence number 200 and contains 50 bytes, with no SYN or FIN. What is the next expected number after in-order delivery?|250|249|251|Sequence numbers count bytes. This segment covers 200 through 249, so the next expected byte is 250.'
  ],
  '95': [
    'A|AAAA|MX',
    'Which standard protocol transfers outgoing email between mail servers?|SMTP|IMAP|DNS|SMTP transfers mail between servers. IMAP is used to access a mailbox.',
    'Which HTTP status code indicates that a requested resource was not found?|404|200|301|404 means Not Found. 200 indicates success and 301 a permanent redirect.'
  ],
  '100': [
    'has|have|Either verb agrees',
    'Choose the word closest in meaning to “concise”.|Brief|Unclear|Repetitive|Concise writing conveys its point in few words.',
    'Complete the sentence. “By the time we arrived, the train ___ already left.”|had|has|will have|The departure happened before another past event. The past perfect uses had followed by a past participle.'
  ],
  '101': ['25%|20%|15%'],
  '102': [
    'No, the blue rectangles could all be non-square|Yes, because squares are rectangles|Yes, if at least one rectangle exists',
    'Riya is ahead of Arun. Arun is ahead of Dev. With no ties, who is last among the three?|Dev|Arun|Riya|The two comparisons order the three as Riya, Arun and then Dev.',
    'If a switch is on, a lamp glows. The lamp is not glowing. Assuming the rule always holds, what follows?|The switch is off|The switch must be on|The rule gives no information|Use the contrapositive. Absence of the guaranteed result rules out the condition.'
  ],
  '103': [
    '4|2|8',
    'A cube is painted on all six faces and cut into 27 congruent smaller cubes. How many have exactly three painted faces?|8|12|6|Only the eight corner cubes touch three original faces.'
  ]
}
