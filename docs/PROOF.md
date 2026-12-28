# Proof on Stellar's test network

Every link opens a real transaction. In all of them the passkey is **simulated** by a software key, unless a line says otherwise. Stellar clears its test network from time to time, so there are pictures of the two most important records at the end. How each one was made is in [EVIDENCE.md](EVIDENCE.md).

## The same scam, two wallets

Made by the page itself. Our server holds the throwaway keys of both wallets.

| Scam | An ordinary wallet | VOW |
|---|---|---|
| Empties the savings | [went through](https://stellar.expert/explorer/testnet/tx/f392fa5c17663b7e7fef3e05e1a0a44633bd75c43b3a574621a8c542e07929e5), 200 dollars to the thief | [refused, 704](https://stellar.expert/explorer/testnet/tx/4bf118a5ffb2884a92cd41170efdc97bb4085aca9e8e6a15532d1c3f2d6a54ea), nothing lost |

## The payment worked. The loan is still there

Real Blend, its own test pool, on 28 December 2026. The passkey is SIMULATED by a software key. Command: `npm run loan`. Numbers: `deployments/loan.json`. What is owed was read from Blend before and after each payment.

| What was done | What was approved | Result |
|---|---|---|
| Saved 150 lumens, then borrowed 100 | the savings end at 99 percent or more of what was put in, the debt rises by the loan and no more | went through: [6878298d](https://stellar.expert/explorer/testnet/tx/6878298d15dce08c2a6bff7d1af384fb91545559256db76dc1aa4d6822800f25), [ce815812](https://stellar.expert/explorer/testnet/tx/ce81581269bcfaed1ce9f41dce979bf48e02703edbec630ec64e70323197eeff) |
| Paid back 100 | "the loan ends at 0" | refused with 704, nothing moved: [d28ca91a](https://stellar.expert/explorer/testnet/tx/d28ca91a274d47c94c5dbade6d9314872811dc985d4364dedc46821234d915b9) |
| Sent a little more than the debt, and tried to send 50 lumens of the savings to a thief | "the loan ends at 0" | refused with 704, savings unchanged: [24aa76c6](https://stellar.expert/explorer/testnet/tx/24aa76c6906b47fc833df5850b16e37bcfe186a1c63f4a75c8282cec2037c83c) |
| Sent a little more than the debt | "the loan ends at 0" | paid. The debt is exactly 0. Blend gave the rest back, so it cost 100.0010436 lumens: [7d7fb5a9](https://stellar.expert/explorer/testnet/tx/7d7fb5a93f2515215351825a216a37823b8c93f352562f773a634b2d7ea61e1b) |
| Borrowed 100 again and paid back 100 | only a spending limit | paid. 0.0005572 lumens were still owed: [daea10f1](https://stellar.expert/explorer/testnet/tx/daea10f1efe3f88d8636a9b6069df81a404bb42db6753de4548d675312848882), [92d93f43](https://stellar.expert/explorer/testnet/tx/92d93f43e63a1e9bbc0d2dc547ec1895bb32631c85cf960d0e19d293f50e3d50) |

Wallet: [`CAS6PDWRZ6LTHG3SUJ6VTPK3OMDLJAWYJDJ25E2EGB24RZUVXBKLNOYG`](https://stellar.expert/explorer/testnet/contract/CAS6PDWRZ6LTHG3SUJ6VTPK3OMDLJAWYJDJ25E2EGB24RZUVXBKLNOYG).

## One payment and seven attacks

The honest payment: [ed441f0d](https://stellar.expert/explorer/testnet/tx/ed441f0ddceda1e33cb8e4d4b5d57c767b2d75749022f5aaebd594679df5a8ca), paid, network fee 0.0198 test XLM.

An ordinary wallet stops at a failed practice run and sends nothing. We sent these **on purpose**, so that you can see Stellar refuse them.

| Attack | Expected | What happened | Record |
|---|---|---|---|
| takes 100 more than the price | wallet refuses, 704 "different ending" | refused with 704, money unchanged | [6b59efba](https://stellar.expert/explorer/testnet/tx/6b59efbabaf52bc7ef28a84dd76ae3ec404989c1541a07f43d83707cf128e19d) |
| takes 100 of the 200 dollars in savings | wallet refuses, 704 "different ending" | refused with 704, money unchanged | [40aee7b6](https://stellar.expert/explorer/testnet/tx/40aee7b6dc4c9667f9260008f3e5c8450037234c6bc0ba6a8045c5df35d4f3b2) |
| borrows in the owner's name | wallet refuses, 704 "different ending" | refused with 704, money unchanged | [36ef73cb](https://stellar.expert/explorer/testnet/tx/36ef73cbc5e0722ffd81f291d7eae8ab891bb845797cf19f90111b6769df0c67) |
| 100 salary lands after the yes and a hidden step takes it | wallet refuses, 719 "too much out" | refused with 719, money unchanged | [d7f052f3](https://stellar.expert/explorer/testnet/tx/d7f052f354db835bac44d34dc059b54638ba71b6266721e620a17a2ac7149af0) |
| the shop's owner switches its code after the yes (real shared code, protocol 28) | wallet refuses, 707 "code changed" | refused with 707, money unchanged | [ebc9395f](https://stellar.expert/explorer/testnet/tx/ebc9395fdf367ec212217fe1da29cc67e4bd631ab0b2f45f73c73d87d26dda5c) |
| On real Blend: savings withdrawn to a thief | wallet refuses, 704 "different ending" | refused with 704, money unchanged | [a176b47f](https://stellar.expert/explorer/testnet/tx/a176b47f200352dfc028a6d1f0e24da14389ee43dab6650df9ce08f26c1a7623) |
| On real Blend: loan in the owner's name, money to a thief | wallet refuses, 704 "different ending" | refused with 704, money unchanged | [58b6ed41](https://stellar.expert/explorer/testnet/tx/58b6ed411bc2923f10b83fd102696fc2b0039c7fe87b5e6db401cfd043e02bc3) |

Also on real Blend: saving 50 lumens [1fa01653](https://stellar.expert/explorer/testnet/tx/1fa0165374384fa7ad91aacb20c70c9d6cb9c4bb6c7727448b634b84321a76f5) and taking 20 back [e170eccc](https://stellar.expert/explorer/testnet/tx/e170eccc78cf6500bfecf5c5420a4cb2b50d04caade3f4ef93ba0629e98aa0fd) both went through. These were made by a script. The page can now save there too.

**When a price moves.** The owner approves "pay at most 50 dollars, keep at least 99 lumens more". The price was changed after the yes:

| Price | What happened | Record |
|---|---|---|
| unchanged | went through | [69824caa](https://stellar.expert/explorer/testnet/tx/69824caabb90d8e9088a26e8d59a6bb26c64823c513b36a0408bd8ec4df180b8) |
| falls by half a percent | went through, inside the limit | [d69b5775](https://stellar.expert/explorer/testnet/tx/d69b5775ed738d8e385d009a6965159d3c667659c6e70f6943719718b9aed0e5) |
| halves | refused with 704, money unchanged | [5b09c1c0](https://stellar.expert/explorer/testnet/tx/5b09c1c096c5747eaf91fb5ab9eb56ac91b2fe2a93d680433b178f83f7eb6fe3) |

**A fair price** (`npm run fair`). A second step of the same payment asks our price check, which compares the swap with Reflector and Chainlink:

| What | What happened | Record |
|---|---|---|
| Honest: 20 dollars for lumens at the market price, checked by Reflector and Chainlink | went through | [cf9415c2](https://stellar.expert/explorer/testnet/tx/cf9415c28797226fa54efbcb7321d02ef8e5f915d7b181eb82fc18ffa87c643d) |
| Scam: a swap at a tenth of the market price | refused with 801 = BadPrice, money unchanged | [85c8bfd9](https://stellar.expert/explorer/testnet/tx/85c8bfd906426efb2b8229af32aecb069bf1b2cff3e2353087f3a5cfc774dbeb) |
| A price feed is 16 minutes old (SIMULATED feeds) | refused with 802 = NoPrice, money unchanged | [229cf4ac](https://stellar.expert/explorer/testnet/tx/229cf4acfb68f35d340503e1d132b0d53c44106b885f4817654c2878308fe11c) |
| The two feeds disagree by 3 percent (SIMULATED feeds) | refused with 803 = Disagree, money unchanged | [35b8b238](https://stellar.expert/explorer/testnet/tx/35b8b238bb51dcef17211598fc0efe03547b128ebbb981f4b536cdd17df55a82) |

The first two use the real feeds. The last two use **simulated** feeds, because nobody can break the real ones.

**Recovery by two of three helpers** (`npm run family`), signed through delegated authentication. The wallet's recovery address is the `family` contract. The pages for this are not built:

| Step | What happened | Record |
|---|---|---|
| One helper alone | REFUSED by the family contract, error 901 = TooFew | [f7318b22](https://stellar.expert/explorer/testnet/tx/f7318b22121d29de26805be9afba9e84ca9e78e1667f800f992fc6adb871c412) |
| One helper and a stranger | REFUSED by the family contract, error 902 = Stranger | [bac1c003](https://stellar.expert/explorer/testnet/tx/bac1c0033e196d82e5c1848d7ca69858c6b691966e6cb786712ee412b83c0d5b) |
| Two helpers ask for a new key | WENT THROUGH | [11ff1af1](https://stellar.expert/explorer/testnet/tx/11ff1af157d04fce23e84182f6582631c2c40d484aef3b37f76f6b7cb03f5e60) |
| The old phone stops it | WENT THROUGH | [75476790](https://stellar.expert/explorer/testnet/tx/75476790fb9d7f24565fab39192ce562c465a677fa98cb43d9cfd57ae14baa0c) |
| Two others of the three ask again | WENT THROUGH | [2ecef7f6](https://stellar.expert/explorer/testnet/tx/2ecef7f6155e37c0689b4eb72b8848fb24393fc9edfac33cd8ba454053c1aa46) |
| Finishing without waiting | refused with error 717 in the dry run, nothing sent | nothing sent |
| After the wait, the new key takes over | WENT THROUGH | [71770814](https://stellar.expert/explorer/testnet/tx/71770814554e0c6e2940281ee3a00679db9347eb1d556c9029e55a714a9fa52f) |
| The old phone tries to pay | refused in the dry run, nothing sent | nothing sent |
| The new phone pays | WENT THROUGH | [c518817c](https://stellar.expert/explorer/testnet/tx/c518817c07ed97564d1124ab859b79ead2a90d4f7aa356cb31957e02ec875c05) |

**Names and a lost phone**, on a wallet that waits 20 seconds instead of days:

| Step | Record |
|---|---|
| The owner proposes the name Ada | [f671daf0](https://stellar.expert/explorer/testnet/tx/f671daf094925b505987485436c91be4d6217ae8c65cee7f3284c83a59f5bcca) |
| Making it count without waiting | refused in the dry run, error 717, nothing sent |
| The owner proposes another name | [a0689273](https://stellar.expert/explorer/testnet/tx/a0689273e6048932e07db5a56259d07b4d7e2532989b53928f378f7cfc5bc657) |
| The owner cancels that one | [034d0c64](https://stellar.expert/explorer/testnet/tx/034d0c646e7804b96963495a55e62dfda13583149be125815e5395fc595ba303) |
| After the wait, Ada counts | [8234d06b](https://stellar.expert/explorer/testnet/tx/8234d06b77a85eb7cb260ef2f539e1e99ab1c04f1f6930fb50011cc13454f0d0) |
| The owner pays Ada | [86b1d658](https://stellar.expert/explorer/testnet/tx/86b1d658b78be894fc1ff27886f753c3edd399aab4422dc771b6241b8b4cb11d) |
| The recovery person asks for a new key | [f7c23d32](https://stellar.expert/explorer/testnet/tx/f7c23d32baad316623806e53813df8bc330d5b8a223d18910238fed9cc0e53ff) |
| The old phone stops it | [94f472bc](https://stellar.expert/explorer/testnet/tx/94f472bc56003c8756a3cba0d698dcaa408e130f9762fb3e2300b027ca9e63e7) |
| The recovery person asks again | [4b57d7a8](https://stellar.expert/explorer/testnet/tx/4b57d7a82e2ce57256870c05fa2c52d8a6bb716670e4a6eaa8027bca8cd82b26) |
| Finishing without waiting | refused in the dry run, error 717, nothing sent |
| After the wait, the new key takes over | [d377fddd](https://stellar.expert/explorer/testnet/tx/d377fdddbec26368aa66347648b45b3de2941591b72fb51b0604e0a6d2542777) |
| The old phone tries to pay | refused in the dry run, nothing sent |
| The new phone pays | [766c20de](https://stellar.expert/explorer/testnet/tx/766c20de99376a6a90ed57ae025814f8048884caa6233faff4ca0e0cf5965c18) |

**A wallet with two owners** (`npm run team`), on a wallet that waits 20 seconds instead of days:

| Step | Record |
|---|---|
| Both owners approve: pay 10 | paid [1865734f](https://stellar.expert/explorer/testnet/tx/1865734f949eacd6a41b43dbbb7323db0ae46cfa416a6cfe83fdb87f098ed3b3) |
| Only the first owner approves | refused with 722 "need both", money unchanged [4d75d865](https://stellar.expert/explorer/testnet/tx/4d75d865ad6386fa8282c949f10b470f7ee0596647ed51f048723ac0ed0dbdd9) |
| Only the second owner approves | refused with 722 "need both", money unchanged [ddf47016](https://stellar.expert/explorer/testnet/tx/ddf47016691c7688efed4d12713b63865001f82ffa468fd0212e2e8a194ad860) |
| Both propose the name Ada | [32b9a75c](https://stellar.expert/explorer/testnet/tx/32b9a75c513c91b1c894efb424483d006b4d067c924dfff8068c6666cb8afe7e) |
| The second owner alone cancels it | [d7dc2f55](https://stellar.expert/explorer/testnet/tx/d7dc2f551c8feab754dfc0e8f9952dd1650c0c71bdccb42ea617cf635e638bf0) |
| The recovery person asks for a new key for the second owner | [488979b4](https://stellar.expert/explorer/testnet/tx/488979b438fc4dcbca4c7280c3ea4cba496e6989bf2d779200d943ff8a36b61b) |
| The first owner alone stops it | [12ae8175](https://stellar.expert/explorer/testnet/tx/12ae8175158cb8fff7e98ba5ab4dad27fa67387f512e312dec5978986a0c52ac) |
| The recovery person asks again | [5b3505c9](https://stellar.expert/explorer/testnet/tx/5b3505c94b45f4144dc998edbd2f478141ff9e5a6d0c87e7ed394bf840a7cfcd) |
| After the wait, only the second owner's key is replaced | [19b7f5d3](https://stellar.expert/explorer/testnet/tx/19b7f5d3d55ed5bbde530d47e1e75c4ba9de10395572c1e1ea8b355b7b163a52) |
| The first owner and the new phone approve: pay 10 | paid [520c4e80](https://stellar.expert/explorer/testnet/tx/520c4e80ab60056e4105d2f89cd4ddeeb57a0e997e9902121ef33244cebb55cd) |

**Contracts on Stellar testnet**

| What | Address |
|---|---|
| Wallet used in the honest payment and the first five attacks | [`CBIJWAG2KSLYXNKDDVA6DZ22ONULV6V7LEKU63HFHLO7KE76FTFAXJMQ`](https://stellar.expert/explorer/testnet/contract/CBIJWAG2KSLYXNKDDVA6DZ22ONULV6V7LEKU63HFHLO7KE76FTFAXJMQ) |
| Test dollars (VUSD, worth nothing) | [`CDB2VHONKTORCHKKHWD7LUQUJ7Y2VE6WHIT5LUHFFYPHYSCBEDYFVENL`](https://stellar.expert/explorer/testnet/contract/CDB2VHONKTORCHKKHWD7LUQUJ7Y2VE6WHIT5LUHFFYPHYSCBEDYFVENL) |
| Demo Savings | [`CD6I7V4IYRQQJCREHKD36FHAZHN2LJUJII6Y75Z7QWMMBYCKPA3Y5QD4`](https://stellar.expert/explorer/testnet/contract/CD6I7V4IYRQQJCREHKD36FHAZHN2LJUJII6Y75Z7QWMMBYCKPA3Y5QD4) |
| Corner Shop, honest | [`CCCJGVBDU55K3DJ7ECEDRYS6APHQOXUQJB3OZEM247SROATKCB6H3JUO`](https://stellar.expert/explorer/testnet/contract/CCCJGVBDU55K3DJ7ECEDRYS6APHQOXUQJB3OZEM247SROATKCB6H3JUO) |
| Lucky Shop, steals | [`CDSQ7FM47HM33JUNHA5Z3AGOZZJWEZ2PE2BLCM742LTYLELZA2GK7LQY`](https://stellar.expert/explorer/testnet/contract/CDSQ7FM47HM33JUNHA5Z3AGOZZJWEZ2PE2BLCM742LTYLELZA2GK7LQY) |
| Changing Shop, shared code | [`CCJH5VDSFJS6C6GOVER7GO5UDKO6SDFDEC6BVY26A2EWNCSQUVR7OPQM`](https://stellar.expert/explorer/testnet/contract/CCJH5VDSFJS6C6GOVER7GO5UDKO6SDFDEC6BVY26A2EWNCSQUVR7OPQM) |
| Wallet that saves in Blend | [`CAUO4OASXB7QNITJXEIIDNYJVGKQY73FXCOQJP4MIFKEQZLUZ4IU5GYW`](https://stellar.expert/explorer/testnet/contract/CAUO4OASXB7QNITJXEIIDNYJVGKQY73FXCOQJP4MIFKEQZLUZ4IU5GYW) |
| Wallet with 20-second waits, for names and a lost phone | [`CAXSZYBNX3REHODAC37XLRKM3XSSIXICV4U35CUAQJYFRFGCWT3IEQHM`](https://stellar.expert/explorer/testnet/contract/CAXSZYBNX3REHODAC37XLRKM3XSSIXICV4U35CUAQJYFRFGCWT3IEQHM) |
| Wallet with two owners | [`CBBRXXVUVETH2XOTCVR4L5HUXKHQLNDGFDILFT7W7WV4NH5QK2YX4UVW`](https://stellar.expert/explorer/testnet/contract/CBBRXXVUVETH2XOTCVR4L5HUXKHQLNDGFDILFT7W7WV4NH5QK2YX4UVW) |
| Our reader for Blend | [`CBZRGCMSYSHGNHMP3M2CWOFNGCO6NNSYUTAPLLXTI3MJG4DPYLW5FAMF`](https://stellar.expert/explorer/testnet/contract/CBZRGCMSYSHGNHMP3M2CWOFNGCO6NNSYUTAPLLXTI3MJG4DPYLW5FAMF) |
| Demo Swap | [`CA7PH2YSJMR7NEO5HAAJAQO4IKISEYBYGCBEFYTVSMJMX2DOWAKMAMMG`](https://stellar.expert/explorer/testnet/contract/CA7PH2YSJMR7NEO5HAAJAQO4IKISEYBYGCBEFYTVSMJMX2DOWAKMAMMG) |
| Wallet that swaps | [`CDFMSST4Q4JAKQ7ZNLJS3JJ3XJAQNX254GEXTOV6MDTJ464UEAHAEWNP`](https://stellar.expert/explorer/testnet/contract/CDFMSST4Q4JAKQ7ZNLJS3JJ3XJAQNX254GEXTOV6MDTJ464UEAHAEWNP) |
| Blend's own test pool, not ours | [`CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF`](https://stellar.expert/explorer/testnet/contract/CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF) |
| Price check | [`CDFOYVTLVUK6W57JUBON2TTAQ7FJWZKGCWPDNDLMFIH2GG5VFP4KU5ZS`](https://stellar.expert/explorer/testnet/contract/CDFOYVTLVUK6W57JUBON2TTAQ7FJWZKGCWPDNDLMFIH2GG5VFP4KU5ZS) |
| Demo Swap at the market price | [`CCBVRF7RNT6JWG4ODXRTNCHJPOTOXJF6RIKYDNDY2HYBCT42AZ6R5NB4`](https://stellar.expert/explorer/testnet/contract/CCBVRF7RNT6JWG4ODXRTNCHJPOTOXJF6RIKYDNDY2HYBCT42AZ6R5NB4) |
| Lucky Swap, gives a tenth | [`CDGCPEQ5BHD2632OROOWJS3EQOR6J3FFHYDGIZKLCZOF5I7DKHUJHUZN`](https://stellar.expert/explorer/testnet/contract/CDGCPEQ5BHD2632OROOWJS3EQOR6J3FFHYDGIZKLCZOF5I7DKHUJHUZN) |
| Reflector, not ours | [`CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) |
| Chainlink, not ours | [`CBUF6IADAWPWIDWRTHJNINKXHG2UTIQ6TU2F2HRAXWAI7OT3KJPKK6O4`](https://stellar.expert/explorer/testnet/contract/CBUF6IADAWPWIDWRTHJNINKXHG2UTIQ6TU2F2HRAXWAI7OT3KJPKK6O4) |
| Family recovery, two of three | [`CBV2KUNMJBWUEM5MWQSRT5DD5MOWKNODPUUJU7O3I3IE2XQRSAYE2OAH`](https://stellar.expert/explorer/testnet/contract/CBV2KUNMJBWUEM5MWQSRT5DD5MOWKNODPUUJU7O3I3IE2XQRSAYE2OAH) |
| Wallet with that recovery | [`CAK4LLWFD5TQLB6BJCVFZOGZCMMONY4ABONTBHNNCVK5ZSRHBVA4H3RQ`](https://stellar.expert/explorer/testnet/contract/CAK4LLWFD5TQLB6BJCVFZOGZCMMONY4ABONTBHNNCVK5ZSRHBVA4H3RQ) |
| Wallet of the fair price proofs | [`CC6ORIDCLCQYE7QHC5MYHJP3OKKYWXMP5WC6EF26VUX5QGV2CVZD5W6A`](https://stellar.expert/explorer/testnet/contract/CC6ORIDCLCQYE7QHC5MYHJP3OKKYWXMP5WC6EF26VUX5QGV2CVZD5W6A) |
| Simulated price feeds, one | [`CAZ2J5QB4Q2HNMAJE4TU7J7RCN7KFZVPPABVXZUTBVJYPP7WLOCPBLWR`](https://stellar.expert/explorer/testnet/contract/CAZ2J5QB4Q2HNMAJE4TU7J7RCN7KFZVPPABVXZUTBVJYPP7WLOCPBLWR) |
| Simulated price feeds, two | [`CBCWSJV7NVERJN2TG5YPDLSHQ6JGS4IYBCTSZVTZ4AJL3ECH5UQEVFJK`](https://stellar.expert/explorer/testnet/contract/CBCWSJV7NVERJN2TG5YPDLSHQ6JGS4IYBCTSZVTZ4AJL3ECH5UQEVFJK) |
| Price check that asks the simulated feeds | [`CDM3NBV6RITX2YLXGFNDURBXRXVJ5QCM7AZC2UAKBYUTNR57RDC27PLO`](https://stellar.expert/explorer/testnet/contract/CDM3NBV6RITX2YLXGFNDURBXRXVJ5QCM7AZC2UAKBYUTNR57RDC27PLO) |
| Holds the code of Changing Shop | [`CDMC6SWM3U2RWPNNUFTH57IXYMK37UAGMXNREV6N7BMYJ42BDE64GEQW`](https://stellar.expert/explorer/testnet/contract/CDMC6SWM3U2RWPNNUFTH57IXYMK37UAGMXNREV6N7BMYJ42BDE64GEQW) |
| Fake coin | [`CAWN3DBID2WDLFU7225BYTDAK6VGV3F5UBYFLH5S5LKJ6FOKMD33B3SO`](https://stellar.expert/explorer/testnet/contract/CAWN3DBID2WDLFU7225BYTDAK6VGV3F5UBYFLH5S5LKJ6FOKMD33B3SO) |

## Pictures, in case the test network is cleared

Taken on 28 December 2026 from the public explorer stellar.expert. It only says "Failed" for a refused payment. The wallet's own error number is in the full record that Stellar's server returns, and the pages show it under "See how it was stopped".

The honest payment, `ed441f0d…`:

![Stellar's record: status successful](paid.png)

The shop that tried to take 100 of the savings too, `40aee7b6…`:

![Stellar's record: status failed](refused.png)
