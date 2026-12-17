// IPL 2027 retained and released player sheets, published 18 November 2026, with the December 9 trade applied. All amounts are in lakh.
export const OPENING_MINI_SEASON = 2027;
export const OPENING_MINI_CAP = 13_000;

type ClubRetention = {
  deduction: number;
  kept: readonly (readonly [playerId: string, salary: number])[];
  released: readonly (readonly [playerId: string, salary: number])[];
};

export const OPENING_RETENTIONS: Readonly<Record<string, ClubRetention>> = {
  CSK: { deduction: 200,
    kept: [["akeal-hosein", 200], ["anshul-kamboj", 340], ["ayush-mhatre", 30], ["dewald-brevis", 220], ["gurjapneet-singh", 220], ["jack-edwards", 300], ["jamie-overton", 150], ["kartik-sharma", 1420], ["liam-livingstone", 600], ["mukesh-choudhary", 30], ["noor-ahmad", 1000], ["rahul-chahar", 520], ["ramakrishna-ghosh", 30], ["ruturaj-gaikwad", 1800], ["sanju-samson", 1800], ["sarfaraz-khan", 75], ["shivam-dube", 1200], ["shreyas-gopal", 30], ["urvil-patel", 30]],
    released: [["akash-madhwal", 30], ["aman-hakim-khan", 40], ["dian-forrester", 75], ["kuldip-yadav", 30], ["macneil-noronha", 30], ["matt-henry", 200], ["matthew-short", 150], ["prashant-veer", 1420], ["spencer-johnson", 150], ["zak-foulkes", 75]],
  },
  DC: { deduction: 550,
    kept: [["ashutosh-sharma", 380], ["auqib-nabi", 840], ["axar-patel", 1650], ["david-miller", 200], ["kl-rahul", 1400], ["kyle-jamieson", 200], ["lungi-ngidi", 200], ["madhav-tiwari", 40], ["mukesh-kumar", 800], ["prithvi-shaw", 75], ["rishabh-pant", 1500], ["sameer-rizvi", 95], ["tripurana-vijay", 30], ["tristan-stubbs", 1000], ["vipraj-nigam", 50], ["zeeshan-ansari", 40]],
    released: [["abishek-porel", 400], ["ajay-mandal", 30], ["dushmantha-chameera", 75], ["karun-nair", 50], ["mitchell-starc", 1175], ["nitish-rana", 420], ["pathum-nissanka", 400], ["rehan-ahmed", 75], ["sahil-parakh", 30]],
  },
  GT: { deduction: 0,
    kept: [["anuj-rawat", 30], ["ashok-sharma", 90], ["glenn-phillips", 200], ["suryansh-shedge", 100], ["harshal-patel", 400], ["jason-holder", 700], ["jayant-yadav", 75], ["jos-buttler", 1575], ["kagiso-rabada", 1075], ["kumar-kushagra", 65], ["manav-suthar", 30], ["mohammed-siraj", 1225], ["mohd-arshad-khan", 130], ["nishant-sindhu", 30], ["prasidh-krishna", 950], ["r-sai-kishore", 200], ["rahul-tewatia", 400], ["rashid-khan", 1800], ["sai-sudharsan", 850], ["shubman-gill", 1650], ["tom-banton", 200], ["washington-sundar", 320]],
    released: [["connor-esterhuizen", 75], ["luke-wood", 75], ["ishant-sharma", 75], ["kulwant-khejroliya", 30], ["yarra-prithvi-raj", 30], ["shahrukh-khan", 400]],
  },
  KKR: { deduction: 600,
    kept: [["angkrish-raghuvanshi", 300], ["anukul-roy", 40], ["cameron-green", 2520], ["finn-allen", 200], ["harshit-rana", 400], ["kartik-tyagi", 30], ["manish-pandey", 75], ["prashant-solanki", 30], ["ramandeep-singh", 400], ["rinku-singh", 1300], ["rovman-powell", 150], ["sarthak-ranjan", 30], ["saurabh-dubey", 30], ["sunil-narine", 1200], ["tim-seifert", 150], ["vaibhav-arora", 180], ["varun-chakravarthy", 1200]],
    released: [["akash-deep", 100], ["blessing-muzarabani", 150], ["daksh-kamra", 30], ["luvnith-sisodia", 30], ["matheesha-pathirana", 1800], ["mustafizur-rahman", 920], ["navdeep-saini", 75], ["rachin-ravindra", 200], ["rahul-tripathi", 75], ["tejasvi-singh-dahiya", 300], ["umran-malik", 75]],
  },
  LSG: { deduction: 0,
    kept: [["abdul-samad", 420], ["aiden-markram", 200], ["akash-singh", 30], ["akshat-raghuwanshi", 220], ["arjun-tendulkar", 30], ["arshin-kulkarni", 30], ["ayush-badoni", 400], ["digvesh-rathi", 30], ["josh-inglis", 860], ["kuldeep-yadav", 1325], ["mayank-yadav", 1100], ["mitchell-marsh", 340], ["mohsin-khan", 400], ["mukul-choudhary", 260], ["nicholas-pooran", 2100], ["prince-yadav", 30], ["sam-curran", 240], ["shahbaz-ahmed", 240]],
    released: [["anrich-nortje", 200], ["avesh-khan", 975], ["george-linde", 100], ["himmat-singh", 30], ["matthew-breetzke", 75], ["naman-tiwari", 100], ["wanindu-hasaranga", 200]],
  },
  MI: { deduction: 0,
    kept: [["arshdeep-singh", 1800], ["ashwani-kumar", 30], ["corbin-bosch", 75], ["jasprit-bumrah", 1800], ["mitchell-santner", 200], ["naman-dhir", 525], ["quinton-de-kock", 100], ["raghu-sharma", 30], ["raj-angad-bawa", 30], ["rohit-sharma", 1630], ["ryan-rickelton", 100], ["shardul-thakur", 200], ["sherfane-rutherford", 260], ["suryakumar-yadav", 1635], ["tilak-varma", 800], ["will-jacks", 525]],
    released: [["allah-ghazanfar", 480], ["atharva-ankolekar", 30], ["danish-malewar", 30], ["deepak-chahar", 925], ["keshav-maharaj", 75], ["krish-bhagat", 30], ["mahipal-lomror", 50], ["mayank-markande", 30], ["mayank-rawat", 30], ["mohammad-salahuddin-izhar", 30], ["robin-minz", 65], ["ruchit-ahir", 30], ["trent-boult", 1250]],
  },
  PBKS: { deduction: 0,
    kept: [["azmatullah-omarzai", 240], ["ben-dwarshuis", 440], ["cooper-connolly", 300], ["hardik-pandya", 1800], ["harnoor-singh", 30], ["harpreet-brar", 150], ["marco-jansen", 700], ["marcus-stoinis", 1100], ["musheer-khan", 30], ["prabhsimran-singh", 400], ["priyansh-arya", 380], ["shashank-singh", 550], ["shreyas-iyer", 2675], ["gurnoor-singh-brar", 130], ["vishnu-vinod", 95], ["vijaykumar-vyshak", 180], ["xavier-bartlett", 80], ["yash-thakur", 160], ["yuzvendra-chahal", 1800]],
    released: [["lockie-ferguson", 200], ["mitchell-owen", 300], ["nehal-wadhera", 420], ["pravin-dubey", 30], ["pyla-avinash", 30], ["vishal-nishad", 30]],
  },
  RR: { deduction: 0,
    kept: [["aman-rao", 30], ["brijesh-sharma", 30], ["dasun-shanaka", 200], ["dhruv-jurel", 1400], ["donovan-ferreira", 100], ["jofra-archer", 1250], ["lhuan-dre-pretorius", 30], ["manimaran-siddharth", 75], ["mohammed-shami", 800], ["nandre-burger", 350], ["ravi-bishnoi", 720], ["ravindra-jadeja", 1400], ["riyan-parag", 1400], ["sandeep-sharma", 400], ["shubham-dubey", 80], ["sushant-mishra", 90], ["vaibhav-suryavanshi", 110], ["yash-raj-punja", 30], ["yashasvi-jaiswal", 1800]],
    released: [["adam-milne", 240], ["emanjot-chahal", 30], ["kuldeep-sen", 75], ["kwena-maphaka", 150], ["ravi-singh", 95], ["shimron-hetmyer", 1100], ["tushar-deshpande", 650], ["vignesh-puthur", 30], ["yudhvir-singh", 35]],
  },
  RCB: { deduction: 0,
    kept: [["abhinandan-singh", 30], ["bhuvneshwar-kumar", 1075], ["devdutt-padikkal", 200], ["jacob-duffy", 200], ["jitesh-sharma", 1100], ["jordan-cox", 75], ["josh-hazlewood", 1250], ["kanishk-chouhan", 30], ["krunal-pandya", 575], ["nuwan-thushara", 160], ["phil-salt", 1150], ["rajat-patidar", 1100], ["rasikh-salam", 600], ["romario-shepherd", 150], ["suyash-sharma", 260], ["tim-david", 300], ["venkatesh-iyer", 700], ["vicky-ostwal", 30], ["virat-kohli", 2100], ["yash-dayal", 500]],
    released: [["jacob-bethell", 260], ["mangesh-yadav", 520], ["richard-gleeson", 160], ["satvik-deswal", 30], ["swapnil-singh", 50], ["vihaan-malhotra", 30]],
  },
  SRH: { deduction: 0,
    kept: [["abhishek-sharma", 1400], ["aniket-verma", 30], ["brydon-carse", 100], ["eshan-malinga", 120], ["harsh-dubey", 30], ["heinrich-klaasen", 2300], ["ishan-kishan", 1125], ["khaleel-ahmed", 480], ["krains-fuletra", 30], ["nathan-ellis", 200], ["nitish-kumar-reddy", 600], ["pat-cummins", 1800], ["praful-hinge", 30], ["sakib-hussain", 30], ["salil-arora", 150], ["shivang-kumar", 30], ["smaran-ravichandran", 30], ["t-natarajan", 500]],
    released: [["amit-kumar", 30], ["david-payne", 150], ["dilshan-madushanka", 75], ["gerald-coetzee", 200], ["jaydev-unadkat", 100], ["kamindu-mendis", 75], ["onkar-tarmale", 30], ["rs-ambrish", 30], ["shivam-mavi", 75], ["travis-head", 1400]],
  },
};
