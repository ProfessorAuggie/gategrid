// GateGrid topic index. Official PDF links are in exam.js. No paper text is stored here.
// Rows are in question order. Columns are lesson code, question page, vertical
// position (%), key page, format, marks, accepted answer (or inclusive range), title.
// The SHA-256 digest identifies the matching unmodified local question paper.
const paperIndex = {
  '2026-1': {
    digest: 'ccfa649cdb671e2ac777b266a3eba7729f902122ec5cd3553fef01dac409ed96',
    rows: `
100 1 18 1 MCQ 1 B Antonyms
103 2 12 1 MCQ 1 C Tile patterns
101 3 12 1 MCQ 1 C Knockout tournament
101 4 12 1 MCQ 1 D Course credits
102 4 54 1 MCQ 1 C Conditional reasoning
100 5 15 1 MCQ 2 B Counting and comprehension
103 6 12 1 MCQ 2 D Orthographic views
101 7 12 1 MCQ 2 A Piecewise payoff
101 8 12 1 MCQ 2 A Javelin results
101 9 12 1 MCQ 2 C Dice outcomes
03 10 18 1 MCQ 1 B Urn probability
00 10 55 1 MCQ 1 A Counting binary matrices
01 11 12 1 MCQ 1 A Eigenvalue multiplicity
20 11 46 1 MCQ 1 B Addressing modes
20 12 12 1 MCQ 1 D Load-store architecture
22 13 12 1 MCQ 1 B Register dependencies
40 14 12 1 MCQ 1 A Coupled recurrences
94 15 12 1 MCQ 1 D TCP connections
95 15 49 1 MSQ 1 ACD HTTP 1.1
01 16 12 1 MSQ 1 BD Matrix null space
10 16 49 1 MSQ 1 AC Boolean equivalence
14 17 12 1 MSQ 1 BC Sign-magnitude arithmetic
34 18 12 1 MSQ 1 BC Min-heap positions
41 19 12 1 MSQ 1 C Hash table insertion
51 20 12 1 MSQ 1 ABC Grammar derivations
50 20 52 1 MSQ 1 BD NFA states
60 21 12 1 MSQ 1 C Token errors
61 21 54 1 MSQ 1 C Parser properties
73 22 12 1 MSQ 1 AC Deadlock conditions
83 22 51 1 MSQ 1 CD Functional dependencies
83 23 12 1 MSQ 1 ABC Dependency preservation
02 23 63 1 NAT 1 3:3 Piecewise continuity
34 23 81 1 NAT 1 11:11 Binary tree height
30 24 12 1 NAT 1 9:9 Variable scope
73 24 57 1 NAT 1 6:6 Resource allocation
14 25 21 1 MCQ 2 C Floating-point arithmetic
13 26 12 1 MCQ 2 B Saturating counter
23 27 12 2 MCQ 2 A Address space
32 28 12 2 MCQ 2 B Linked list length
34 29 12 2 MCQ 2 D Tree insertion order
45 30 12 2 MCQ 2 A Weighted graphs
64 31 12 2 MCQ 2 D Control flow
81 32 12 2 MCQ 2 B Relational calculus
94 33 12 2 MCQ 2 B TCP transmission
91 34 12 2 MCQ 2 B Sliding windows
02 35 12 2 MSQ 2 ACD Absolute value functions
00 35 53 2 MSQ 2 A Vertex covers
11 36 12 2 MSQ 2 BD Minterms
45 37 12 2 MSQ 2 AD Distinct edge weights
45 38 12 2 MSQ 2 BD Depth-first search
50 39 12 2 MSQ 2 C Closure under intersection
51 40 12 2 MSQ 2 BD Context-free derivations
62 41 12 2 MSQ 2 ABD Type declarations
23 42 12 2 MSQ 2 BC Cache and MMU
00 43 12 2 MSQ 2 BC Graph colouring
93 43 52 2 MSQ 2 ABC Address allocation
00 44 12 2 NAT 2 34:34 Matchings on a path
03 44 19 2 NAT 2 4.24:4.26 Discrete random variable
24 44 33 2 NAT 2 77.3:77.3 Disk access time
22 44 48 2 NAT 2 95:95 Pipeline stalls
31 45 12 2 NAT 2 65536:65536 Recursive calls
34 45 46 2 NAT 2 7:7 Preorder traversal
70 46 12 2 NAT 2 4:4 Process creation
71 46 46 2 NAT 2 9.5:9.5 CPU scheduling
83 46 62 2 NAT 2 6:6 Candidate keys
    `
  },
  '2026-2': {
    digest: '5016950bc4e5c96676fb526e3247bab243a3dde422b6cb40a8531cc9b45f36ff',
    rows: `
100 1 18 1 MCQ 1 A Synonyms
103 2 12 1 MCQ 1 C Cut squares
101 3 12 1 MCQ 1 A Weather probability
101 4 12 1 MCQ 1 A Stock prices
102 4 49 1 MCQ 1 C Logical implication
100 5 15 1 MCQ 2 A Word analogies
103 6 12 1 MCQ 2 A Missing tiles
102 7 12 1 MCQ 2 A Highway connectivity
103 8 12 1 MCQ 2 B Cell patterns
101 9 20 1 MCQ 2 C Dice outcomes
00 10 18 1 MCQ 1 A Predicate logic
34 11 12 1 MCQ 1 A Tree traversals
53 12 12 1 MCQ 1 D Turing machine decisions
03 12 49 1 MCQ 1 B Probability density
80 13 12 1 MCQ 1 C Database abstractions
10 14 12 1 MCQ 1 B Boolean identities
63 14 53 1 MCQ 1 C Heap storage
24 15 12 1 MCQ 1 C Interrupt handling
30 16 12 1 MCQ 1 A C program behaviour
85 17 12 1 MCQ 1 A Concurrent transactions
90 17 48 1 MCQ 1 B Link bandwidth
95 18 12 1 MCQ 1 C Broadcast protocols
71 18 49 1 MCQ 1 B Preemptive scheduling
40 19 12 1 MCQ 1 A Growth rates
40 20 12 1 MSQ 1 AB Recurrence bounds
00 20 53 1 MSQ 1 ABC Binary relations
02 21 12 1 MSQ 1 AC Definite integral
14 21 51 1 MSQ 1 BD Two’s complement
51 22 12 1 MSQ 1 BC Grammar ambiguity
41 22 44 1 NAT 1 3:3 Hash collisions
01 22 54 1 NAT 1 24:24 Linear systems
42 22 71 1 NAT 1 3:3 Merge sort
93 23 12 1 NAT 1 4094:4094 Subnet masks
14 23 20 1 NAT 1 -60.25:-60.25 IEEE 754 conversion
60 23 28 1 NAT 1 13:13 Token definitions
00 24 15 1 MCQ 2 C Spanning trees
45 25 12 1 MCQ 2 A Directed acyclic graphs
40 25 49 2 MCQ 2 A Array scan complexity
44 26 12 2 MCQ 2 A Optimal cost tables
11 27 12 2 MCQ 2 B Boolean minimization
61 28 12 2 MCQ 2 D LR parsing
83 29 12 2 MCQ 2 D Schema normalization
91 30 12 2 MCQ 2 D Cyclic redundancy checks
20 30 49 2 MCQ 2 B Instruction encoding
64 31 12 2 MCQ 2 A Control flow analysis
84 32 12 2 MCQ 2 A Dense and sparse indexes
50 33 12 2 MSQ 2 CD Finite automata
51 34 12 2 MSQ 2 ACD Context-free languages
34 35 12 2 MSQ 2 AC Search tree leaves
33 36 12 2 MSQ 2 AB Stack and queue operations
72 37 12 2 MSQ 2 ABC Concurrent processes
23 38 12 2 MSQ 2 AB Direct-mapped cache
75 38 72 2 NAT 2 16417:16417 Free block tracking
74 39 12 2 NAT 2 1536:1536 TLB reach
74 39 28 2 NAT 2 3:3 Variable partitions
23 39 46 2 NAT 2 128:128 Memory organization
22 39 60 2 NAT 2 2.30:2.40 Processor speedup
94 40 12 2 NAT 2 4:4 TCP window
12 40 28 2 NAT 2 6:6 Circuit selection
30 40 57 2 NAT 2 9:9 Pointer evaluation
31 41 12 2 NAT 2 1:1 Recursive intervals
01 41 52 2 NAT 2 48:48 Determinant scaling
03 41 58 2 NAT 2 0.5:0.5 Independent coin tosses
02 41 72 2 NAT 2 40:40 Discontinuities
91 42 12 2 NAT 2 30:30 Link protocol design
    `
  },
  '2025-1': {
    digest: '81a6517cc058c3a471dce9a39a6bb2291f4fff9aa7ebebe6a5f337f61e25ee81',
    rows: `
100 1 18 1 MCQ 1 A English articles
100 2 13 1 MCQ 1 B Vocabulary in context
101 3 13 1 MCQ 1 C Class averages
102 4 13 1 MCQ 1 A Family relationships
103 5 13 1 MCQ 1 C Map reading
100 6 21 1 MCQ 2 C Reading comprehension
101 7 13 1 MCQ 2 A Parallel lines
101 8 13 1 MCQ 2 A Dice probability
103 9 13 1 MCQ 2 A Paper folding
101 10 13 1 MCQ 2 B Flavour combinations
24 10 58 1 MCQ 1 A Interrupt service sequence
60 12 13 1 MCQ 1 C Symbol tables
64 13 13 1 MCQ 1 B Code optimization
74 14 13 1 MCQ 1 A Demand paging
85 15 13 1 MCQ 1 C Transaction schedules
90 16 13 1 MCQ 1 B OSI layer functions
00 17 13 1 MCQ 1 D Function composition
45 18 13 1 MCQ 1 B Spanning trees
51 19 13 1 MCQ 1 A Grammar derivations
40 20 13 1 MCQ 1 A Solving a recurrence
84 21 13 1 MSQ 1 BD B+ tree updates
94 22 13 1 MSQ 1 BD TCP handshake
01 23 13 1 MSQ 1 AD Linear system parameters
10 24 13 1 MSQ 1 BD Boolean functions
14 25 13 1 MSQ 1 BD Two’s complement
34 26 13 1 MSQ 1 AB Binary search trees
21 27 13 1 MSQ 1 ABC Processor data path
50 28 13 1 MSQ 1 D NFA conversion
70 29 13 1 NAT 1 21:21 Multiprogramming
00 30 13 1 NAT 1 195:195 Counting ternary strings
02 31 13 2 NAT 1 -2.1:-1.9 Piecewise functions
03 32 13 2 NAT 1 0.49:0.51 Fake coin probability
41 33 13 2 NAT 1 435:435 Bubble sort swaps
30 34 13 2 NAT 1 25:25 Parameter passing
34 35 13 2 NAT 1 5:5 Rooted tree height
23 36 16 2 MCQ 2 A Cache mapping
20 37 13 2 MCQ 2 B Instruction format
71 38 13 2 MCQ 2 A Dual processor scheduling
81 39 13 2 MCQ 2 A Tuple relational calculus
92 40 13 2 MCQ 2 A Packet forwarding
01 41 13 2 MCQ 2 D Matrix eigenvalues
11 42 13 2 MCQ 2 A Sum of products
45 43 13 2 MCQ 2 C Breadth-first trees
52 44 13 2 MCQ 2 C Recognizing language classes
51 45 13 2 MCQ 2 C Context-free constraints
61 46 13 2 MSQ 2 AD First and follow sets
83 47 13 2 MSQ 2 BC Functional dependencies
00 48 13 2 MSQ 2 BD Predicate logic
00 49 13 2 MSQ 2 B Algebraic structures
50 50 13 2 MSQ 2 C Deterministic automata
75 51 13 2 NAT 2 65468:65468 Disk blocks
64 52 13 2 NAT 2 6:6 Three-address code
23 53 13 2 NAT 2 11.83:11.87 Two-level cache
74 54 13 2 NAT 2 6:6 Optimal replacement
82 55 13 2 NAT 2 26:26 Nested SQL queries
03 56 13 2 NAT 2 0.949:0.952 Independent bit errors
93 57 13 2 NAT 2 7:7 IPv4 fragmentation across routers
03 58 13 2 NAT 2 0.300:0.302 Probability density
13 59 13 2 NAT 2 5:5 Finite state machine
13 60 13 2 NAT 2 7:8 D flip-flops
31 61 13 2 NAT 2 5:5 Recursive array processing
32 62 13 2 NAT 2 5:5 Linked lists
30 63 16 2 NAT 2 46:46 Integer operations
45 64 13 2 NAT 2 5:5 Edge weight limit
41 64 47 2 NAT 2 10:11 Double hashing
    `
  },
  '2025-2': {
    digest: '6ed18668acb46b636ca0badf132d904756e4377a9972e8484a05eaebe9f17ddd',
    rows: `
100 1 19 1 MCQ 1 C Sentence completion
100 2 13 1 MCQ 1 C Word analogies
101 3 13 1 MCQ 1 A Exponential equations
103 4 13 1 MCQ 1 A Folding a cube
101 5 13 1 MCQ 1 B Prime numbers
102 6 16 1 MCQ 2 B Conversation inference
102 7 13 1 MCQ 2 B Letter patterns
101 8 13 1 MCQ 2 A Interpreting data
101 9 13 1 MCQ 2 D Rectangle geometry
102 10 13 1 MCQ 2 C River networks
01 11 16 1 MCQ 1 C Matrix powers
02 11 54 1 MCQ 1 A Integration by parts
34 12 13 1 MCQ 1 B Full binary trees
01 13 13 1 MCQ 1 A Non-singular matrices
00 13 52 1 MCQ 1 A Quantifiers
93 14 13 1 MCQ 1 B Address resolution
92 15 13 1 MCQ 1 A Routing protocols
93 16 13 1 MCQ 1 D IPv4 headers
30 17 13 1 MCQ 1 D String copying
41 18 13 1 MCQ 1 A Minimum comparisons
64 18 49 1 MCQ 1 C Backpatching
62 19 13 1 MCQ 1 C Translation rules
93 20 13 1 MCQ 1 D Ethernet and IPv4
51 20 54 1 MCQ 1 A Deterministic pushdown automata
53 21 13 1 MCQ 1 D Grammar decision problems
71 21 50 1 MCQ 1 D Process arrivals
85 22 13 1 MSQ 1 BC Transaction integrity
20 22 56 1 MSQ 1 D Instruction set architecture
45 23 13 1 MSQ 1 BCD Breadth-first search
53 24 13 1 MSQ 1 BC Language closure properties
12 25 13 2 MSQ 1 ABC Logic circuit outputs
14 25 69 2 NAT 1 13:13 Signed multiplication
30 26 13 2 NAT 1 21:21 Loop evaluation
13 26 36 2 NAT 1 250:250 Ripple counters
34 26 48 2 NAT 1 4:4 Tree insertion
91 27 16 2 MCQ 2 A Stop-and-wait protocol
45 28 13 2 MCQ 2 C Weighted graph paths
34 29 13 2 MCQ 2 A Meld operations
23 30 13 2 MCQ 2 A Cache tag bits
61 30 53 2 MCQ 2 C Grammar parsing
42 31 13 2 MCQ 2 D Bitonic arrays
00 31 55 2 MSQ 2 BC Binary functions
11 32 13 2 MSQ 2 AD Karnaugh maps
01 33 13 2 MSQ 2 ABC Linear system solutions
33 34 13 2 MSQ 2 A Stack operations
83 35 13 2 MSQ 2 CD Schema dependencies
74 36 13 2 MSQ 2 D Page replacement
73 37 13 2 MSQ 2 CD Resource allocation graph
14 38 13 2 MSQ 2 ABC Floating-point operations
10 38 54 2 MSQ 2 BCD Boolean identities
51 39 13 2 MSQ 2 CD Comparing grammars
50 40 13 2 MSQ 2 AC Regular languages
85 41 13 2 MSQ 2 B Transaction interleaving
82 42 13 2 MSQ 2 ACD Student database queries
23 43 13 2 NAT 2 4.0:4.0 Cache hierarchy
22 43 38 2 NAT 2 260.20:261.20 Pipeline performance
84 43 50 2 NAT 2 33:33 B+ tree capacity
74 44 13 2 NAT 2 11:11 Logical address space
45 44 32 2 NAT 2 6:6 Graph algorithm analysis
50 45 13 2 NAT 2 6:6 Products of symbols
21 45 35 2 NAT 2 3.0:3.0 Instruction throughput
30 46 13 2 NAT 2 111:111 Array indexing
30 47 13 2 NAT 2 46:46 Function calls
03 47 62 2 NAT 2 0.5:0.5 Quadratic root probability
03 48 13 2 NAT 2 0.70:0.80 Uniform random interval
    `
  },
  '2024-1': {
    digest: '18cf9ac15c01bdbf9d767c7a402d63234a28ae91c8ec227090ba5a5fdef121dd',
    rows: `
100 1 16 1 MCQ 1 A Word intensity
101 1 53 1 MCQ 1 D Real variables
101 2 10 1 MCQ 1 A Sample median
101 2 48 1 MCQ 1 C Coin denominations
101 3 10 1 MCQ 1 A Logarithms
100 4 13 1 MCQ 2 C Completing a passage
101 5 10 1 MCQ 2 A Paper dimensions
101 6 10 1 MCQ 2 C Pie chart analysis
103 7 10 1 MCQ 2 A Paper folding
103 7 45 1 MCQ 2 A Line symmetry
02 8 15 1 MCQ 1 D Maximum of functions
01 8 52 1 MCQ 1 B Product of eigenvalues
14 9 10 1 MCQ 1 B Signed integers
03 9 47 1 MCQ 1 B Random permutations
24 10 10 1 MCQ 1 C DMA cycle stealing
95 11 10 1 MCQ 1 C Web requests
40 11 61 1 MCQ 1 A Array checks
30 12 10 1 MCQ 1 C Loop execution
31 13 10 1 MCQ 1 C Recursive input
80 14 10 1 MCQ 1 D Entity relationships
84 15 10 1 MCQ 1 A B+ tree occupancy
83 15 43 1 MSQ 1 AC First normal form
50 16 10 1 MSQ 1 CD Regular language operations
70 16 49 1 MSQ 1 D Thread properties
70 17 10 1 MSQ 1 BC Process states
61 17 41 1 MSQ 1 AD Bottom-up parsers
03 18 10 1 MSQ 1 BC Probability bounds
12 18 45 1 MSQ 1 AC Gate propagation delays
94 19 10 1 MSQ 1 AD TCP connection
22 19 48 2 MSQ 1 ABC Five-stage pipeline
93 20 10 2 MSQ 1 AC IP header changes
00 20 45 2 NAT 1 2:2 One-to-one functions
61 20 57 2 NAT 1 6:6 Operator precedence
00 21 10 2 NAT 1 16:16 Spanning tree count
81 21 21 2 NAT 1 2:2 Relational operations
90 22 16 2 MCQ 2 B File transfer delay
62 23 10 2 MCQ 2 A Attribute dependencies
61 24 10 2 MCQ 2 A First and follow sets
64 25 10 2 MCQ 2 D Intermediate code
72 26 10 2 MCQ 2 A Shared variables
34 26 61 2 MCQ 2 D Heap construction
40 27 10 2 MCQ 2 A Recurrence bounds
34 27 54 2 MCQ 2 A Min-heap indices
83 28 10 2 MSQ 2 BCD Functional dependencies
45 28 52 2 MSQ 2 C Depth-first tree
85 29 10 2 MSQ 2 BCD Read-write schedules
10 29 54 2 MSQ 2 AB Minterm expressions
30 30 10 2 MSQ 2 BD C functions
01 30 57 2 MSQ 2 A Rectangular matrices
50 31 10 2 MSQ 2 BC DFA acceptance
00 32 10 2 MSQ 2 BC Graph colouring
00 32 45 2 MSQ 2 BD Binary operators
23 33 10 2 MSQ 2 BC Cache write policies
24 33 50 2 NAT 2 4096:4096 Disk geometry
21 33 62 2 NAT 2 3:3 Program speedup
22 33 81 2 NAT 2 3.00:3.00 Instruction mix
70 34 10 2 NAT 2 14:14 Fork and wait
92 34 38 2 NAT 2 40:40 Forwarding table
51 34 73 2 NAT 2 179:179 Chomsky normal form
45 35 10 2 NAT 2 60:60 Depth-first forest
50 35 22 2 NAT 2 44:44 Regular expressions
74 35 42 2 NAT 2 6596:6596 Page size
03 35 58 2 NAT 2 0.370:0.380 Drawing balls
12 36 10 2 NAT 2 4:4 Multiplexers
93 36 56 2 NAT 2 6:6 IP fragmentation
    `
  },
  '2024-2': {
    digest: 'b5012f2e7da399f4129e9ac5c1713493e3374ba9c9d30d600383dc535b3b5072',
    rows: `
100 1 16 1 MCQ 1 C Word intensity
101 1 53 1 MCQ 1 A Element combinations
101 2 10 1 MCQ 1 A Student preferences
101 2 49 1 MCQ 1 C Logarithm equation
102 3 10 1 MCQ 1 B Number sequences
100 4 13 1 MCQ 2 C Sentence ordering
101 5 10 1 MCQ 2 C Profit and loss
101 6 10 1 MCQ 2 D Power generation charts
103 7 10 1 MCQ 2 A Cutting cubes
102 8 10 1 MCQ 2 A Array patterns
24 9 15 1 MCQ 1 C DMA transfer rate
00 9 49 1 MCQ 1 A Propositional logic
30 10 10 1 MCQ 1 A Argument evaluation
14 11 10 1 MCQ 1 B IEEE 754 format
40 12 12 1 MCQ 1 A Recurrence relations
02 12 54 1 MCQ 1 B Continuous functions
00 13 10 1 MCQ 1 B Adjacency matrices
03 13 48 1 MCQ 1 B Dice probability
85 14 10 1 MCQ 1 A Transaction guarantees
80 14 49 1 MCQ 1 A Weak entities
60 15 10 1 MCQ 1 B Compiler phases
50 16 10 1 MCQ 1 A Regular expressions
94 17 10 1 MSQ 1 B TCP packets
74 17 49 1 MSQ 1 BCD Memory management unit
70 18 10 1 MSQ 1 AB Process events
84 18 45 1 MSQ 1 AB File organization
85 19 10 1 MSQ 1 ACD Two-phase locking
93 19 46 1 MSQ 1 BC IPv4 fragmentation
62 20 10 1 MSQ 1 BD Attribute grammars
10 20 46 2 MSQ 1 BC Boolean expressions
20 21 10 2 MSQ 1 A Instruction formats
93 22 10 2 MSQ 1 CD IP header fields
30 22 43 2 MSQ 1 ABD String pointers
00 23 10 2 NAT 1 5:5 Partial orders
44 23 25 2 NAT 1 3:3 Array replacements
30 24 15 2 MCQ 2 B C program output
71 25 10 2 MCQ 2 B Process scheduling
93 25 55 2 MCQ 2 A IP address range
34 26 10 2 MCQ 2 A Binary search trees
61 27 10 2 MCQ 2 A Parsing table entries
50 28 10 2 MCQ 2 B Epsilon transitions
32 29 13 2 MCQ 2 B Contiguous subarrays
64 30 10 2 MCQ 2 A Intermediate expressions
03 31 10 2 MCQ 2 D Dependent random variables
81 31 45 2 MCQ 2 B Relational algebra
72 32 10 2 MSQ 2 BC Semaphore ordering
01 32 62 2 MSQ 2 AB Row swaps
33 33 10 2 MSQ 2 BCD Stack capacity
14 34 10 2 MSQ 2 ABD Base conversion
11 35 10 2 MSQ 2 CD Boolean minterms
45 36 10 2 MSQ 2 D Weighted graph edges
51 36 47 2 MSQ 2 BC Grammar derivations
24 37 10 2 NAT 2 29.50:30.50 Disk rotation
94 37 27 2 NAT 2 4:4 Congestion window
91 37 43 2 NAT 2 500:500 Ethernet speed
83 37 57 2 NAT 2 50:50 Functional dependencies
20 37 81 2 NAT 2 32:32 Register encoding
22 38 10 2 NAT 2 2.9:3.1 Pipeline speedup
45 38 30 2 NAT 2 9:9 Minimum spanning trees
00 38 60 2 NAT 2 2:2 Chromatic number
20 39 10 2 NAT 2 34:34 Byte addressing
50 39 51 2 NAT 2 15:15 Language length bounds
00 39 67 2 NAT 2 4:4 Modular groups
74 40 10 2 NAT 2 1028:1028 Page table size
61 40 40 2 NAT 2 9:9 SLR parsing
    `
  }
}
