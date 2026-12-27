// Club or league sources are recorded beside each verified channel.
const clubChannels: Record<string, Record<string, string>> = {
  superlega: {
    // ITAS TRENTINO TN: https://www.legavolley.it/club/itas-trentino/6862/
    '1669': 'https://www.youtube.com/user/RTTRVOLLEY',
    // CUCINE LUBE CIVITAN.MC: https://www.legavolley.it/club/cucine-lube-civitanova/6860/
    '3711': 'https://www.youtube.com/user/lubevolleymc',
    // SIR SUSA SCAI PERUGIA: https://www.legavolley.it/club/sir-susa-scai-perugia/6865/
    '7290': 'https://www.youtube.com/channel/UCaqDD5gvrybIDsgltOQdzog',
    // Modena Volley: https://www.modenavolley.it/
    '7506': 'https://www.youtube.com/@MODENAVOLLEY66',
    // PALLAVOLO PADOVA: https://www.legavolley.it/club/pallavolo-padova/6866/
    '7646': 'https://www.youtube.com/user/PallavoloPadova',
    // VERO VOLLEY MONZA: https://www.legavolley.it/club/vero-volley-monza/6868/
    '7647': 'https://www.youtube.com/user/verovolley1',
    // ALLIANZ MILANO: https://www.legavolley.it/club/allianz-milano/6858/
    '8138': 'https://www.youtube.com/channel/UCj0dPL2-FVSHb0EjVDz6m1g',
    // GAS SALES BLUENERGY PC: https://www.legavolley.it/club/gas-sales-bluenergy-piacenza/6861/
    '8616': 'https://www.youtube.com/@gassalesbluenergypiacenza',
    // RANA VERONA: https://www.legavolley.it/club/rana-verona/6864/
    '9159': 'https://www.youtube.com/channel/UC23TjTUKexP2JkzNS5Q3OLw',
    // CISTERNA VOLLEY: https://www.legavolley.it/club/cisterna-volley/6859/
    '10433': 'https://www.youtube.com/@cisternavolley',
    // ACQUA SANT'ANNA CUNEO: https://www.legavolley.it/club/acqua-santanna-cuneo/6863/
    '10868': 'https://www.youtube.com/@CuneoVolleyTV',
    // TINET PRATA DI PORDENONE: https://www.legavolley.it/club/tinet-prata-di-pordenone/6897/
    '11472': 'https://www.youtube.com/channel/UCZGJ1mkjB0rEyIUsGEcw1IQ',
  },
  a2m: {
    // GRUPPO CONSOLI SFERC BRESCIA: https://www.legavolley.it/club/consoli-sferc-brescia/6874/
    '7652': 'https://www.youtube.com/channel/UCvrr47vsho2Wg4wtLZr6OqQ',
    // CONSAR  RAVENNA: https://www.legavolley.it/club/consar-ravenna/6872/
    '10027': 'https://www.youtube.com/user/RoburCosta',
    // Virtus Volley Fano: https://www.youtube.com/@VirtusVolleyFano
    '10550': 'https://www.youtube.com/@VirtusVolleyFano',
    // RINASCITA LAGONEGRO PZ: https://www.legavolley.it/club/rinascita-lagonegro/6876/
    '10874': 'https://www.youtube.com/user/rinascitavolley',
    // YUASA BAT GROTTAZZ. FM: https://www.legavolley.it/club/yuasa-battery-grottazzolina/6898/
    '11466': 'https://www.youtube.com/@MGSCUOLAPALLAVOLO.',
    // DOMOTEK REGGIO CALABRIA  RC: https://www.legavolley.it/club/domotek-reggio-calabria/6901/
    '11474': 'https://www.youtube.com/@VolleyReggioCalabria',
    // CONAD REGGIO EMILIA: https://www.legavolley.it/club/conad-reggio-emilia/6902/
    '11476': 'https://www.youtube.com/user/VolleyTricolore',
    // BELLUNO VOLLEY   BL: https://www.legavolley.it/club/belluno-volley/6883/
    '11605': 'https://www.youtube.com/@BellunoVolley',
    // JV GIOIA DEL COLLE: https://www.legavolley.it/club/jv-gioia-del-colle/6889/
    '11657': 'https://www.youtube.com/@joyvolleygioiadelcolle',
  },
  a3m: {
    // AURISPA DFV CAPO DI LEUCA LE: https://www.legavolley.it/club/aurispa-dfv-capo-di-leuca/6880/
    '8614': 'https://www.youtube.com/user/PallavoloAzzurra',
    // PERSONALTIME SDONÀ DI PIAVE VE: https://www.legavolley.it/club/personal-time-san-dona-di-piave/6892/
    '8667': 'https://www.youtube.com/@VolleyTeamSanDona',
    // AVIMEC MODICA RG: https://www.legavolley.it/club/avimec-modica/6881/
    '8708': 'https://www.youtube.com/@avimeccvolleymodica5969',
    // ERMGROUP ALTOTEV. SGIUSTINO PG: https://www.legavolley.it/club/ermgroup-altotevere/6886/
    '10195': 'https://www.youtube.com/@VolleyAltotevere',
    // SARLUX SARROCH CA: https://www.legavolley.it/club/sarlux-sarroch/6893/
    '10291': 'https://www.youtube.com/@sarrochpolisportivavolley2005',
    // CUS CAGLIARI   CA: https://www.legavolley.it/club/cus-cagliari/6884/
    '10295': 'https://www.youtube.com/@CUSCagliariOfficial',
    // NEGRINI CTE ACQUI TERME AL: https://www.legavolley.it/club/negrini-cte-acqui-terme/6891/
    '10296': 'https://www.youtube.com/@pallavololabollente',
    // GABBIANO FARMAMED MANTOVA MN: https://www.legavolley.it/club/gabbiano-farmamed-mantova/6887/
    '10457': 'https://www.youtube.com/@gabbianotopteamvolleymanto1042',
    // BCC TECBUS CASTELLANAGROTTE BA: https://www.legavolley.it/club/bcc-tecbus-castellana-grotte/6882/
    '10546': 'https://www.youtube.com/channel/UC7W7Aso7NuCH-hu-YKsisjQ',
    // SAV TREBASELEGHE: https://www.legavolley.it/club/sav-trebaseleghe/6894/
    '10751': 'https://www.youtube.com/@silvolley',
    // Green Volley Galatone: https://www.youtube.com/channel/UCnWGqWAcRU42rwlKwHPIurg
    '10753': 'https://www.youtube.com/channel/UCnWGqWAcRU42rwlKwHPIurg',
    // CAMPI REALI CANTÙ: https://www.legavolley.it/club/campi-reali-cantu/6900/
    '11471': 'https://www.youtube.com/channel/UCsuKDTYaW5H0q4fw-VjOipA',
    // TONNO CALLIPO VIBO VALENTIA: https://www.legavolley.it/club/tonno-callipo-vibo-valentia/6908/
    '11480': 'https://www.youtube.com/user/CALLIPOVOLLEYTV',
    // KERAKOLL SASSUOLO MO: https://www.legavolley.it/club/kerakoll-sassuolo/6904/
    '11482': 'https://www.youtube.com/@volleysassuolo4373',
    // ALLIANZ ARBIT BRUGHERIO MB: https://www.legavolley.it/club/allianz-arbit-brugherio/6909/
    '11606': 'https://www.youtube.com/channel/UCNOb2DcJFTvhgzFzD0DlZvw',
    // Romeo Sorrento Folgore Massa: https://www.youtube.com/@folgoremassa
    '11607': 'https://www.youtube.com/@folgoremassa',
    // TERNI VOLLEY ACADEMY SSD SRL: https://www.legavolley.it/club/terni-volley-academy/6895/
    '11608': 'https://www.youtube.com/@TerniVolleyAcademy',
    // MARICOR CORIGLIANO: https://www.legavolley.it/club/maricor-corigliano/6910/
    '11609': 'https://www.youtube.com/channel/UCKoBP0_bAWeC9KcrjyltkSQ',
  },
  a1f: {
    // PROSECCO DOC A.CARRARO IMOCO: https://www.legavolleyfemminile.it/club/prosecco-doc-a-carraro-imoco-conegliano/710953/roster/
    '7300': 'https://www.youtube.com/channel/UCbn-wUbxcw51VchCcXF0BqA',
    // IGOR GORGONZOLA NOVARA: https://www.legavolleyfemminile.it/club/igor-gorgonzola-novara/710948/roster/
    '7447': 'https://www.youtube.com/@IgorVolleyChannel',
    // IL BISONTE FIRENZE: https://www.legavolleyfemminile.it/club/il-bisonte-firenze/710949/roster/
    '7650': 'https://www.youtube.com/user/BisonteAzzurraVolley',
    // SAVINO DEL BENE SCANDICCI: https://www.legavolleyfemminile.it/club/savino-del-bene-scandicci/710955/roster/
    '7706': 'https://www.youtube.com/channel/UCyHpswavR-Rs6ssmF4BvLCQ',
    // NUMIA VERO VOLLEY MILANO  MI: https://www.legavolleyfemminile.it/club/numia-vero-volley-milano/710951/roster/
    '8026': 'https://www.youtube.com/user/verovolley1',
    // REALE MUTUA FENERA CHIERI: https://www.legavolleyfemminile.it/club/reale-mutua-fenera-chieri-76/710954/roster/
    '8442': 'https://www.youtube.com/channel/UCWBqoEwSdn2OEPksLvIty1g',
    // MEGABOX  OND.SAVIO VALLEFOGLIA: https://www.legavolleyfemminile.it/club/megabox-ond-savio-vallefoglia/710950/roster/
    '9005': 'https://www.youtube.com/channel/UCORJe8X_oTULWF08C82I1vA',
    // CHORUSLIFE VOLLEY BERGAMO BG: https://www.legavolleyfemminile.it/club/choruslife-volley-bergamo/710944/roster/
    '9160': 'https://www.youtube.com/channel/UCIcScoLzPoQwpbxiH_E3TnA',
    // OMAG CONSOLINI VOLLEY 1907  RN: https://www.legavolleyfemminile.it/club/omag-consolini-volley-1907/710952/roster/
    '10863': 'https://www.youtube.com/@ConsoliniVolley',
    // CBF Balducci HR Macerata: https://www.youtube.com/watch?v=BrrQzBS8XGE
    '10865': 'https://www.youtube.com/channel/UCOKsNK4KSoDiX-CpB59tWGg',
    // UYBA Volley Busto Arsizio: https://www.youtube.com/watch?v=0SLO9AY2Klc
    '10895': 'https://www.youtube.com/channel/UCRQKEYEUd8KSd-X-yyXe6Eg',
    // BANCA VALSABBINA MILLENIUM BS: https://www.legavolleyfemminile.it/club/banca-valsabbina-millenium-brescia/710972/roster/
    '11467': 'https://www.youtube.com/@VolleyMilleniumBrescia',
    // CDA VOLLEY TALMASSONS FVG: https://www.legavolleyfemminile.it/club/cda-volley-talmassons-fvg/710971/roster/
    '11469': 'https://www.youtube.com/@asdVolleyTalmassons_fipav',
    // Granda Volley Cuneo: https://www.youtube.com/@GrandaVolleyCuneo/shorts
    '11655': 'https://www.youtube.com/@GrandaVolleyCuneo',
  },
  a2f: {
    // FUTURAGIOVANI BUSTO ARSIZIO VA: https://www.legavolleyfemminile.it/club/erreci-busto-arsizio/710960/roster/
    '8632': 'https://www.youtube.com/channel/UC-2wd7L8o3PfcOTorEZEbrw',
    // AKADEMIA SANT'ANNA MESSINA: https://www.legavolleyfemminile.it/club/cosedil-f3-motors-akademia-messina/710961/roster/
    '10064': 'https://www.youtube.com/channel/UCDUkn6grfWXbNlG6OrPpvpg',
    // NARCONON VOLLEY  MELENDUGNO LE: https://www.legavolleyfemminile.it/club/narconon-volley-melendugno/710964/roster/
    '10274': 'https://www.youtube.com/channel/UCqsU_t7ueTDFS2FEQmLBG8w',
    // ITAS TRENTINO TN: https://www.legavolleyfemminile.it/club/itas-trentino/710962/roster/
    '10537': 'https://www.youtube.com/user/RTTRVOLLEY',
    // CLAI IMOLA VOLLEY: https://www.legavolleyfemminile.it/club/clai-imola-volley/710957/roster/
    '10566': 'https://www.youtube.com/@ClaiImolaVolley',
    // NUVOLI' ALTAFRATTE PADOVA: https://www.legavolleyfemminile.it/club/nuvoli-altafratte-padova/710965/roster/
    '10673': 'https://www.youtube.com/@altafrattevolley',
    // OLIO PANTALEO VOLLEY FASANO: https://www.legavolleyfemminile.it/club/olio-pantaleo-volley-fasano/710966/roster/
    '10762': 'https://www.youtube.com/channel/UCedCda0YIqqwYAvzQAfFwIQ',
    // TENAGLIA  ALTINO AVASTESE VOL: https://www.legavolleyfemminile.it/club/tenaglia-altino-avastese-volley/710969/roster/
    '10929': 'https://www.youtube.com/@asdaltinovolley',
    // PANBISCO' LEONESSA ALTAMURA: https://www.legavolleyfemminile.it/club/panbisco-leonessa-altamura/710967/roster/
    '10932': 'https://www.youtube.com/@PanbiscoLeonessaVolleyAltamura',
    // SIGEL SEAP MARSALA VOLLEY: https://www.legavolleyfemminile.it/club/sigel-seap-marsala-volley/710963/roster/
    '10939': 'https://www.youtube.com/channel/UCG4ZUBq2jMd0g3EwiERgGYg',
    // WASH4GREEN MONVISO VOLLEY: https://www.legavolleyfemminile.it/club/wash4green-monviso-volley/710974/roster/
    '11464': 'https://www.youtube.com/channel/UCQCUmbr9Egbs5UcnJV9iT1Q',
    // BARTOCCINI +ENERGIA PERUGIA: https://www.legavolleyfemminile.it/club/bartoccini-energia-perugia/710973/roster/
    '11465': 'https://www.youtube.com/channel/UC2ySvyiiIex9kSA-n8346KQ',
    // Volley Offanengo: https://www.youtube.com/@volley-offanengo
    '11656': 'https://www.youtube.com/@volley-offanengo',
  },
  a3f: {
    // Volley Modena ASD: https://www.youtube.com/channel/UClSseriWKA6dDuKStVhIzVw
    '11468': 'https://www.youtube.com/channel/UClSseriWKA6dDuKStVhIzVw',
    // Pallavolo Concorezzo: https://www.youtube.com/@PALLAVOLOCONCOREZZOChannel/videos
    '11470': 'https://www.youtube.com/@PALLAVOLOCONCOREZZOChannel',
    // Arena Volley Team Verona: https://www.youtube.com/@cdav1969
    '11486': 'https://www.youtube.com/@cdav1969',
    // AZIMUT GIORGIONE TV: https://giorgionepallavolo.it/
    '11488': 'https://www.youtube.com/channel/UCUKOqnIL_BEt5oaXtZg7MVQ',
    // Volley 2001 Garlasco: https://www.volley2001garlasco.it/
    '11489': 'https://www.youtube.com/channel/UCLNTwlp9V_RK1yUafCceaaw',
    // Modena Volley: https://www.modenavolley.it/
    '11490': 'https://www.youtube.com/@MODENAVOLLEY66',
    // BANCA ANNIA ADUNA WOMEN PD: https://www.adunapadovawomen.com/
    '11492': 'https://www.youtube.com/channel/UCjzGMC8LfuEq_CncyaKsVwg',
    // New Volley Ripalta: https://www.youtube.com/@newvolleyripalta
    '11493': 'https://www.youtube.com/@newvolleyripalta',
    // Vesuvio Oplonti Volley: https://www.youtube.com/watch?v=tO09O9UKrl4
    '11496': 'https://www.youtube.com/@VesuvioOplontiTV',
    // Florens Vigevano: https://www.youtube.com/channel/UClRHjVfSJhEO4biIuEia0fw/videos
    '11501': 'https://www.youtube.com/channel/UClRHjVfSJhEO4biIuEia0fw',
    // Passione Valdarno Volley: https://www.youtube.com/@passionevaldarnovolley
    '11602': 'https://www.youtube.com/@passionevaldarnovolley',
    // ACQUA S.BERNARDO MONDOVI' CN: https://mondovivolley.it/
    '11603': 'https://www.youtube.com/channel/UCGLOlaZtu4j5Od1mKtk1XeA',
    // GSO VILLA CORTESE MI: https://www.villacortesevolley.eu/
    '11604': 'https://www.youtube.com/channel/UC8DxOwVqhkny1-x8EFEU3tw',
  },
  bm: {
    // Sant'Anna Tomcar: https://www.youtube.com/SANTANNAVOLLEY
    '7482': 'https://www.youtube.com/@SANTANNAVOLLEY',
    // Roma 7 Volley: https://www.youtube.com/channel/UCvEee-U4KrS5uSSiBexEctg
    '7885': 'https://www.youtube.com/channel/UCvEee-U4KrS5uSSiBexEctg',
    // Armundia Virtus Team: https://www.youtube.com/watch?v=_aQiL-yco4Y
    '8106': 'https://www.youtube.com/channel/UC039mIH5wQ_IlNSebyKqMAw',
    // Volley Treviso: https://www.youtube.com/@VolleyTreviso
    '8180': 'https://www.youtube.com/@VolleyTreviso',
    // Canottieri Ongina Volley: https://www.youtube.com/watch?v=ZB_qgAC6k64
    '8214': 'https://www.youtube.com/channel/UCP6LPa6pjS0wMHIo1LiRJmw',
    // NOVAVOLLEY LORETO 2014 AN: https://www.novavolley.it/
    '8215': 'https://www.youtube.com/channel/UCSoRvBFMSadWX_uIDj08z6A',
    // Rione Terra Volley: https://www.youtube.com/@rioneterravolleychannel8546
    '8387': 'https://www.youtube.com/@rioneterravolleychannel8546',
    // Aquila Volley Bronte: https://www.youtube.com/@aquilavolleybrontechannel
    '8553': 'https://www.youtube.com/@aquilavolleybrontechannel',
    // Era Volley Pontedera: https://www.youtube.com/@ERAVOLLEY/streams
    '8691': 'https://www.youtube.com/@ERAVOLLEY',
    // Dual Volley: https://www.youtube.com/@DualVolley
    '8742': 'https://www.youtube.com/@DualVolley',
    // Invicta Grosseto: https://www.youtube.com/@261019683/streams
    '8745': 'https://www.youtube.com/@261019683',
    // Elisa Volley Pomigliano: https://www.youtube.com/@ElisaVolleyPomigliano/streams
    '8802': 'https://www.youtube.com/@ElisaVolleyPomigliano',
    // Volley Leverano: https://www.youtube.com/@volleyleverano5919
    '8804': 'https://www.youtube.com/@volleyleverano5919',
    // Villa d'Oro Pallavolo Modena: https://www.youtube.com/watch?v=B52VNTpbeBw
    '9057': 'https://www.youtube.com/@VilladOroPallavoloModena',
    // UniTrento Volley: https://www.youtube.com/@UniTrentoVolleychannel
    '9074': 'https://www.youtube.com/@UniTrentoVolleychannel',
    // INDECO MOLFETTA BA: https://pallavolomolfetta.it/
    '10203': 'https://www.youtube.com/user/nuovapallavolomolfet',
    // Pallavolo Sestese 1945: https://www.youtube.com/watch?v=NBJjZTEtDGA
    '10349': 'https://www.youtube.com/channel/UCMExIgBk45uxEa4c7JzaY0A',
    // M.C. Volley: https://www.youtube.com/@M.C.VOLLEYSERIEB
    '10350': 'https://www.youtube.com/@M.C.VOLLEYSERIEB',
    // Ciclope Volley Bronte: https://www.youtube.com/watch?v=DqDnPzW4-fU
    '10360': 'https://www.youtube.com/@CiclopeVolleyBronte',
    // Vero Volley Monza B: https://www.verovolley.com/nicolo-mapelli-da-record-49-punti-in-una-partita-di-serie-b/
    '10399': 'https://www.youtube.com/user/verovolley1',
    // Yaka Volley Malnate: https://www.youtube.com/@yakavolleytv
    '10403': 'https://www.youtube.com/@yakavolleytv',
    // Bassano Volley: https://www.youtube.com/@BassanoVolley
    '10411': 'https://www.youtube.com/@BassanoVolley',
    // 4 Torri Volley Ferrara: https://www.youtube.com/@4torrivolleyferraratv420
    '10416': 'https://www.youtube.com/@4torrivolleyferraratv420',
    // Volley 2001 Garlasco: https://www.volley2001garlasco.it/
    '10552': 'https://www.youtube.com/channel/UCLNTwlp9V_RK1yUafCceaaw',
    // AS Novi Pallavolo: https://www.youtube.com/@a.s.novipallavolonoviligur2410
    '10630': 'https://www.youtube.com/@a.s.novipallavolonoviligur2410',
    // Pallavolo Cremonese: https://www.youtube.com/@PallavoloCremonese
    '10632': 'https://www.youtube.com/@PallavoloCremonese',
    // Scalia Volley Sciacca: https://www.youtube.com/channel/UCaRmmgdoZ5fWQ6eD3-J-sNA
    '10656': 'https://www.youtube.com/channel/UCaRmmgdoZ5fWQ6eD3-J-sNA',
    // Scanzovolley Giovanile: https://www.youtube.com/watch?v=t-c93sLHdH4
    '10664': 'https://www.youtube.com/channel/UCaFI2cbmetvJqBUwWwoUgDw',
    // ROSSELLA ETS CARONNO VA: https://www.caronnopertusellavolley.it/
    '10669': 'https://www.youtube.com/channel/UCbX4VtFheNx2CAvpJNlhZ0A',
    // Pallavolo Massanzago: https://www.youtube.com/@PallavoloMassanzago
    '10675': 'https://www.youtube.com/@PallavoloMassanzago',
    // Volley Veneto Bardolino: https://www.youtube.com/@volleyvenetobardolino
    '10677': 'https://www.youtube.com/@volleyvenetobardolino',
    // BCC FELSINEA BOLOGNA BO: https://pallavolobologna.it/
    '10679': 'https://www.youtube.com/@pallavolobolognatv4345',
    // San Severino Volley: https://www.youtube.com/@sanseverinovolley-b5f
    '10684': 'https://www.youtube.com/@sanseverinovolley-b5f',
    // Sir Safety Perugia Academy: https://www.youtube.com/@SirSafetyPerugiaAcademy
    '10690': 'https://www.youtube.com/@SirSafetyPerugiaAcademy',
    // Papiro Volley Fiumefreddo: https://www.youtube.com/@papirovolleyfiumefreddo5683
    '10714': 'https://www.youtube.com/@papirovolleyfiumefreddo5683',
    // QUERZOLI VOLLEY FORLÌ SRL FC: https://volleyforli.it/
    '10717': 'https://www.youtube.com/@VolleyForli',
    // ALBISOLA PALLAVOLO SSD R.L. SV: https://www.albisolapallavolo.it/
    '10831': 'https://www.youtube.com/@VolleyGroupChannel',
    // ReS Volley: https://www.youtube.com/@resvolley7883
    '10834': 'https://www.youtube.com/@resvolley7883',
    // Olympo Volley: https://www.youtube.com/@olympovolley5516
    '10838': 'https://www.youtube.com/@olympovolley5516',
    // Club Arezzo Volleyball Academy: https://www.youtube.com/watch?v=8oKTG3u3JME
    '10845': 'https://www.youtube.com/channel/UCsnrzLnHnX0hu4E6Ip4cfZQ',
    // Aduna Volley Casalserugo: https://linktr.ee/casalserugopallavolo
    '10899': 'https://www.youtube.com/channel/UCCtL3NJgvu4BbfOUgQ4bDPA',
    // VOLLEY CASORIA NA: https://www.volleycasoria.it/
    '10927': 'https://www.youtube.com/channel/UCpgjeLkLPwJw7x0o6suD3uw',
    // Sicily BVS: https://www.youtube.com/@Sicily_bvs/videos
    '10948': 'https://www.youtube.com/@Sicily_bvs',
    // Stadium Pallavolo Mirandola: https://www.youtube.com/@stadiumpallavolo
    '11475': 'https://www.youtube.com/@stadiumpallavolo',
    // Pallavolo Val Chisone Pinerolo: https://www.youtube.com/watch?v=qFKeQ4ulUXA
    '11566': 'https://www.youtube.com/channel/UC8HNJmWSGLi9KqbqrR-ci7Q',
    // Scuola Pallavolo Biellese: https://www.youtube.com/watch?v=RMxDoMohbnI
    '11567': 'https://www.youtube.com/channel/UC3jHbpTfqBO0XzLURJ27dRw',
    // Pallavolo Missaglia: https://www.youtube.com/watch?v=hrx-bjN_a6c
    '11571': 'https://www.youtube.com/channel/UCWuoDYEA9EYibeiw7A3KwMw',
    // Desio Volley Brianza: https://www.youtube.com/channel/UCOG92hAr9u374AtN1OM3Qkw
    '11572': 'https://www.youtube.com/channel/UCOG92hAr9u374AtN1OM3Qkw',
    // Cornedo Volley: https://www.youtube.com/@cornedovolleyofficial8534
    '11577': 'https://www.youtube.com/@cornedovolleyofficial8534',
    // Volley Libertas Fiume Veneto: https://www.youtube.com/watch?v=Hs-W4LKX8eQ
    '11578': 'https://www.youtube.com/channel/UCHuXlF9NrbekbQ8TkCFKVOg',
    // Pallavolo Cavezzo: https://www.youtube.com/@pallavolocavezzo
    '11579': 'https://www.youtube.com/@pallavolocavezzo',
    // Volley Prato: https://www.youtube.com/@volleypratoa.s.d.1242
    '11584': 'https://www.youtube.com/@volleypratoa.s.d.1242',
    // GSA Pallavolo Ariano: https://www.youtube.com/watch?v=7HxSLKrOmJM
    '11590': 'https://www.youtube.com/channel/UCa_xbPafGW-zTzzLoVnoiqw',
    // UDAS Pallavolo Cerignola: https://www.youtube.com/@Udas-m9u3l
    '11596': 'https://www.youtube.com/@Udas-m9u3l',
    // Ecoplast Volley Gela: https://www.youtube.com/watch?v=WOJR38CMSCg
    '11598': 'https://www.youtube.com/channel/UCFatBuQdPofOxePa6EXIyIQ',
    // Giarratana Volley: https://www.youtube.com/watch?v=-wvC5I_qi9g
    '11599': 'https://www.youtube.com/channel/UCnu88z9h9_2ktQVvidB-MFQ',
    // ASD RUBICONE IN VOLLEY FC: https://www.rubiconeinvolley.it/
    '11621': 'https://www.youtube.com/user/RubiconeInVolley',
    // MODENA VOLLEY MO: https://www.modenavolley.it/
    '11623': 'https://www.youtube.com/user/pallavolomodenaTV',
    // Gas Sales Bluenergy Volley Piacenza: https://www.gassalespiacenza.it/press-release/serie-b-i-biancorossi-rimontano-ma-bardolino-vince-al-tie-break/
    '11624': 'https://www.youtube.com/@gassalesbluenergypiacenza',
    // CUCINE LUBE CIVITANOVA MC: https://www.lubevolley.it/
    '11626': 'https://www.youtube.com/user/lubevolleymc',
    // Lupi Santa Croce: https://www.youtube.com/@LUPIMATCHLIVETV
    '11629': 'https://www.youtube.com/@LUPIMATCHLIVETV',
    // Marino Pallavolo: https://www.youtube.com/watch?v=RDPjOapW93Y
    '11633': 'https://www.youtube.com/@PallavoloMarino',
    // SIR FENICE ROMA RM: https://www.cdpfenice.it/
    '11637': 'https://www.youtube.com/@fenicepallavoloroma5705',
    // JVC Civita Castellana: https://www.youtube.com/watch?v=x9PBPthrgyQ
    '11638': 'https://www.youtube.com/channel/UCQlmGi9fGmdp1-705_oK2zw',
    // Tuscania Volley: https://www.youtube.com/@tuscaniavolleyofficial
    '11639': 'https://www.youtube.com/@tuscaniavolleyofficial',
    // Montorio Volley: https://www.youtube.com/@Montorio-Volley
    '11643': 'https://www.youtube.com/@Montorio-Volley',
    // Vibrotek Volley Taranto: https://www.youtube.com/@VibrotekVolleyTarantoTV
    '11645': 'https://www.youtube.com/@VibrotekVolleyTarantoTV',
    // TYA Pallavolo Marigliano: https://www.youtube.com/channel/UC3TKXGix03Q57dzteY_a_zg
    '11661': 'https://www.youtube.com/channel/UC3TKXGix03Q57dzteY_a_zg',
    // KIOENE PADOVA PD: https://www.pallavolopadova.com/
    '11675': 'https://www.youtube.com/user/PallavoloPadova',
    // Volley Gibellina 2004: https://www.youtube.com/@VolleyGibellina2004
    '11677': 'https://www.youtube.com/@VolleyGibellina2004',
    // FERRAMENTA ASTORI MONTICHI. BS: https://www.volleymontichiari.it/
    '11681': 'https://www.youtube.com/channel/UC1iGzqNWgB1uq8zE9knn2cw',
    // Volley Piovese: https://www.youtube.com/watch?v=b1QW2-XseoM
    '11683': 'https://www.youtube.com/channel/UCrWqVVxz3IXWP6MHVcdLWxQ',
  },
  b1f: {
    // Volleyrò Casal de Pazzi: https://www.youtube.com/@volleyrocasaldepazzi907
    '6886': 'https://www.youtube.com/@volleyrocasaldepazzi907',
    // GRUPPO ANGELINI V.C. CESENA FC: https://volleyclubcesena.it/
    '7892': 'https://www.youtube.com/channel/UC7ZuHnQWc7DkyBlWFIecTvQ',
    // Pallavolo Capo d'Orso Palau: https://www.youtube.com/@capodorsopalau1984
    '8319': 'https://www.youtube.com/@capodorsopalau1984',
    // Volano Volley: https://www.youtube.com/watch?v=8PGQa411-8A
    '8471': 'https://www.youtube.com/channel/UCJzCSNvfI6RP-oh2yTbdZcA',
    // CORTINA EXPRESS IMOCO  TV: https://imocovolley.it/
    '8675': 'https://www.youtube.com/channel/UCbn-wUbxcw51VchCcXF0BqA',
    // Pieralisi Volley Jesi: https://www.youtube.com/@PieralisiVolleyJesi1974
    '8785': 'https://www.youtube.com/@PieralisiVolleyJesi1974',
    // Pallavolo San Giorgio: https://www.youtube.com/@PallavoloSangiorgio/streams
    '10587': 'https://www.youtube.com/@PallavoloSangiorgio',
    // Vicenza Volley: https://www.youtube.com/c/VicenzaVolley
    '10704': 'https://www.youtube.com/@VicenzaVolley',
    // Pallavolo Cerea: https://www.youtube.com/@asdpallavolocerea5745
    '10778': 'https://www.youtube.com/@asdpallavolocerea5745',
    // CUS TORINO TO: https://www.custorino.it/
    '10788': 'https://www.youtube.com/user/CusTorinoVideo',
    // Club76 Fenera Chieri: https://www.youtube.com/@Club76dirette
    '10888': 'https://www.youtube.com/@Club76dirette',
    // Cogne Aosta Volley: https://www.youtube.com/@cogneaostavolley
    '10890': 'https://www.youtube.com/@cogneaostavolley',
    // Pallavolo Picco Lecco: https://www.youtube.com/channel/UCVBlmmGifZjhu_KcgPkuxEQ
    '10896': 'https://www.youtube.com/channel/UCVBlmmGifZjhu_KcgPkuxEQ',
    // Areasport Peschiera: https://www.youtube.com/watch?v=6ohJr5d_sMc
    '10903': 'https://www.youtube.com/@areasportpeschiera',
    // GPS Volley Group Schio: https://www.youtube.com/@volleygroupdirette/streams
    '10904': 'https://www.youtube.com/@volleygroupdirette',
    // Centro Volley Reggiano: https://www.youtube.com/@centrovolleyreggiano6125
    '10912': 'https://www.youtube.com/@centrovolleyreggiano6125',
    // Futura Volley Teramo: https://www.youtube.com/channel/UCHawH_rXRYIo6M2mwUt6veA
    '10930': 'https://www.youtube.com/channel/UCHawH_rXRYIo6M2mwUt6veA',
    // Star Volley Bisceglie: https://www.youtube.com/@StarVolleyBisceglie
    '10933': 'https://www.youtube.com/@StarVolleyBisceglie',
    // Pallavolo Alfieri Cagliari: https://www.youtube.com/@pallavoloalfiericagliari206
    '10940': 'https://www.youtube.com/@pallavoloalfiericagliari206',
    // Volley Torbole Casaglia: https://www.youtube.com/@volleytorbolecasaglia3199/streams
    '10945': 'https://www.youtube.com/@volleytorbolecasaglia3199',
    // Europea 92 Isernia: https://www.youtube.com/channel/UCkArxpw-cQMe3hmnDbmKBWw
    '11511': 'https://www.youtube.com/channel/UCkArxpw-cQMe3hmnDbmKBWw',
    // VBC Arnopolis Omac Active: https://www.youtube.com/@vbcarnopolis9626
    '11512': 'https://www.youtube.com/@vbcarnopolis9626',
    // Blu Team Pavia di Udine: https://www.youtube.com/@asdbluteampaviadiudine8314
    '11513': 'https://www.youtube.com/@asdbluteampaviadiudine8314',
    // ASCOT BTM MONCALIERI TO: https://lasalliano.it/
    '11518': 'https://www.youtube.com/channel/UCYLwWIX4EdiQfeGQuiKZopA',
    // Universo in Volley Pavia: https://www.youtube.com/@universoinvolleya.s.d.6137/streams
    '11519': 'https://www.youtube.com/@universoinvolleya.s.d.6137',
    // Polisportiva Vobarno Volley: https://www.youtube.com/@PolisportivaVobarnoVolley
    '11520': 'https://www.youtube.com/@PolisportivaVobarnoVolley',
    // Carpe Diem Volley: https://www.youtube.com/watch?v=gFA50ZPHGdc
    '11521': 'https://www.youtube.com/channel/UCII3lMxs85Qjqm56jxC5mvg',
    // Dream Volley Nardo: https://www.youtube.com/@DreamVolleyOfficial
    '11522': 'https://www.youtube.com/@DreamVolleyOfficial',
    // Volley 2.0 Crema: https://www.youtube.com/watch?v=Xe_TfxLZXEU
    '11523': 'https://www.youtube.com/channel/UCiiDqugn6AW2RKlxsupDW-A',
    // ICS Volley Santa Lucia: https://www.youtube.com/@i.c.s.volleysantalucia7227/videos
    '11524': 'https://www.youtube.com/@i.c.s.volleysantalucia7227',
    // Versilia Pietrasanta Volley: https://www.youtube.com/watch?v=0E4kQSpsKwQ
    '11525': 'https://www.youtube.com/channel/UCrSbZPYewzKVV7VYg-q9aAA',
    // Ferraro SMI Roma Volley B1: https://www.youtube.com/watch?v=wPjPc0oBPSo
    '11527': 'https://www.youtube.com/channel/UC9Wzy4uVinJ38YckP7lF4eA',
    // A.S.D. ORLANDINA VOLLEY ME: https://orlandinavolley.com/
    '11601': 'https://www.youtube.com/@OrlandinaVolleyFemminile',
    // Vero Volley Monza B: https://women.volleybox.net/it/vero-volley-monza-b-t10696
    '11614': 'https://www.youtube.com/user/verovolley1',
    // Busnago Volleyball Team: https://www.youtube.com/@BusnagoVolleyballTeam/streams
    '11615': 'https://www.youtube.com/@BusnagoVolleyballTeam',
    // SAP SICUREZZA VAP PC: https://volleyacademypiacenza.it/
    '11625': 'https://www.youtube.com/@volleyacademypiacenza3032',
    // Alessandria Volley: https://www.youtube.com/@alvolleychannel2744
    '11654': 'https://www.youtube.com/@alvolleychannel2744',
    // US Torri Volley: https://www.youtube.com/@USTorriVolley
    '11684': 'https://www.youtube.com/@USTorriVolley',
    // Volley Academy Valtellina e Valchiavenna: https://www.youtube.com/watch?v=7BoxR10vUiA
    '11685': 'https://www.youtube.com/@VAVV_Volley',
    // Modena Volley B: https://women.volleybox.net/it/modena-volley-b-t53019
    '11686': 'https://www.youtube.com/@MODENAVOLLEY66',
    // Riccione Volley: https://www.youtube.com/@riccionevolley
    '11687': 'https://www.youtube.com/@riccionevolley',
    // Brembo Volley Team: https://www.youtube.com/@brembovolleyteam6225
    '11688': 'https://www.youtube.com/@brembovolleyteam6225',
  },
  b2f: {
    // Polisportiva Mandello Volley: https://www.youtube.com/@pol.mandellovolley208/streams
    '8402': 'https://www.youtube.com/@pol.mandellovolley208',
    // Volley Lurano 95: https://www.youtube.com/@volleylurano9030
    '8633': 'https://www.youtube.com/@volleylurano9030',
    // Pallavolo Prato: https://www.youtube.com/@PallavoloPrato
    '9137': 'https://www.youtube.com/@PallavoloPrato',
    // IGLINA ALBISOLA PALL. SV: https://www.albisolapallavolo.it/
    '10120': 'https://www.youtube.com/@VolleyGroupChannel',
    // Pallavolo Olginate: https://www.youtube.com/channel/UCBMOSICan-uTIqr0dA6QqWA
    '10123': 'https://www.youtube.com/channel/UCBMOSICan-uTIqr0dA6QqWA',
    // BRESCIA VOLLEY BS: https://www.bresciavolley.it/
    '10366': 'https://www.youtube.com/@bresciavolley',
    // Planet Volley Verona: https://www.youtube.com/@planetvolleyvr
    '10374': 'https://www.youtube.com/@planetvolleyvr',
    // AS Labruna Fenix Monopoli: https://www.youtube.com/@AsLabrunaFenixMonopoli
    '10390': 'https://www.youtube.com/@AsLabrunaFenixMonopoli',
    // Volley San Lucido: https://www.youtube.com/watch?v=bGEDehYnFKI
    '10391': 'https://www.youtube.com/@VolleySanLucido-un9uy',
    // Duo Volley Castellanza: https://www.youtube.com/watch?v=VXdXu1gLpDY
    '10404': 'https://www.youtube.com/@duovolley',
    // Lardini Filottrano: https://www.youtube.com/watch?v=e07If7ZTdak
    '10426': 'https://www.youtube.com/channel/UCDaub1WLETsXBQz-WfgW2yA',
    // Normac Group Volley Genova: https://www.youtube.com/channel/UCX1QJovygINgfbJPBimh8lw
    '10581': 'https://www.youtube.com/channel/UCX1QJovygINgfbJPBimh8lw',
    // Lilliput Pallavolo: https://www.youtube.com/@PallavoloLilliput/streams
    '10600': 'https://www.youtube.com/@PallavoloLilliput',
    // Como Volley: https://www.youtube.com/watch?v=FLWYx49HT6w
    '10605': 'https://www.youtube.com/channel/UC6-GhRMdS-AXxqbfGoV975w',
    // Laguna Volley: https://www.youtube.com/@LagunaVolleyLIVE
    '10610': 'https://www.youtube.com/@LagunaVolleyLIVE',
    // Pallavolo I'Giglio: https://www.youtube.com/@pallavoloigiglio_85
    '10617': 'https://www.youtube.com/@pallavoloigiglio_85',
    // SANTOROCREATIVEHUB SALERNO SA: https://www.guiscards.it/
    '10623': 'https://www.youtube.com/channel/UCAPykc8EVlfPlEqdG8zdC5Q',
    // Arabona Volley: https://www.youtube.com/watch?v=XzIzdoe0eIs
    '10624': 'https://www.youtube.com/@arabonavolley',
    // Clementina 2020 Volley: https://www.youtube.com/@ClementinaVolley
    '10758': 'https://www.youtube.com/@ClementinaVolley',
    // Pallavolo Cabiate: https://www.youtube.com/@asdpallavolocabiate8970/streams
    '10761': 'https://www.youtube.com/@asdpallavolocabiate8970',
    // Ambra Cavallini Volley: https://www.youtube.com/@AmbraCavalliniChannel
    '10767': 'https://www.youtube.com/@AmbraCavalliniChannel',
    // Argentario Progetto VolLei: https://www.youtube.com/watch?v=1sJJFLWt8d8
    '10771': 'https://www.youtube.com/@argentarioprogettovollei9764',
    // EUROSPIN MONVISO PINEROLO TO: https://monvisovolley.com/
    '10794': 'https://www.youtube.com/@unionvolleypinerolo8043',
    // Valpala Brembana Volley: https://www.youtube.com/watch?v=Qg38-8GNkCk
    '10796': 'https://www.youtube.com/channel/UCm5m1yssOCDyx4tkd9x_s-A',
    // Volley Barzano: https://www.youtube.com/@giocosportbarzano_volley
    '10802': 'https://www.youtube.com/@giocosportbarzano_volley',
    // Terraglio Volley: https://www.youtube.com/@TerraglioVolley/videos
    '10807': 'https://www.youtube.com/@TerraglioVolley',
    // Minerva Volley Parma: https://www.youtube.com/@MinervaVolleyParma
    '10811': 'https://www.youtube.com/@MinervaVolleyParma',
    // Pallavolo Faenza: https://www.youtube.com/watch?v=ZmoKIl-RzX8
    '10812': 'https://www.youtube.com/channel/UCNnRbMNA8QZ98plniWmeLDg',
    // Pallavolo Collemarino: https://www.youtube.com/watch?v=Ec90xR_-cII
    '10813': 'https://www.youtube.com/channel/UCFFj36L5IlpXcPV06ZSw3Hw',
    // Empoli Pallavolo: https://www.youtube.com/@EmpolipallavoloASD
    '10815': 'https://www.youtube.com/@EmpolipallavoloASD',
    // Vitt Chiusi: https://www.youtube.com/watch?v=pnZkt11keKk
    '10817': 'https://www.youtube.com/@VittChiusi',
    // Volley Terracina: https://www.youtube.com/volleyterracinatv/videos
    '10818': 'https://www.youtube.com/@volleyterracinatv',
    // ORSACUTI VOLLEY CAPURSO BA: https://www.orsacapurso.it/
    '10824': 'https://www.youtube.com/@orsacapurso',
    // FLV Cerignola: https://www.youtube.com/@Flvcerignola/videos
    '10825': 'https://www.youtube.com/@Flvcerignola',
    // MTS Santena Volley Academy: https://www.youtube.com/@mtsvolleyacademy6118/videos
    '10889': 'https://www.youtube.com/@mtsvolleyacademy6118',
    // Pallavolo Agrate: https://www.youtube.com/@VolleyAgrate71
    '10898': 'https://www.youtube.com/@VolleyAgrate71',
    // Polisportiva iCaRe Cavriago: https://www.youtube.com/watch?v=Ni96bs6ofVE
    '10913': 'https://www.youtube.com/channel/UCqCIG5qWfHRX64SPuADr1bw',
    // Chianti Volley Firenze: https://www.youtube.com/@chiantivolleyfirenze5177/streams
    '10915': 'https://www.youtube.com/@chiantivolleyfirenze5177',
    // Priverno Volley: https://www.youtube.com/watch?v=Pbqr5k62Mpg
    '10920': 'https://www.youtube.com/@privernovolley',
    // Volleyrò Casal de Pazzi: https://www.youtube.com/@volleyrocasaldepazzi907
    '10921': 'https://www.youtube.com/@volleyrocasaldepazzi907',
    // Monteroni Volley: https://www.youtube.com/watch?v=-GDFJleN6hM
    '10952': 'https://www.youtube.com/channel/UCJpaoPeDDksiNG2QQorLusg',
    // Arzano Volley: https://www.youtube.com/@arzanovolley9536
    '11485': 'https://www.youtube.com/@arzanovolley9536',
    // Volley Parella Torino: https://www.youtube.com/@VolleyParellaTo/streams
    '11487': 'https://www.youtube.com/@VolleyParellaTo',
    // Volley Academy Volpiano: https://www.youtube.com/channel/UCMFLjiehi55psdl6bcLWY9A/videos
    '11491': 'https://www.youtube.com/channel/UCMFLjiehi55psdl6bcLWY9A',
    // PROMOBALL  BS: https://promoball.it/
    '11502': 'https://www.youtube.com/channel/UCOqsdj3Y60lNMCx_lNchsWA',
    // AS Novi Pallavolo: https://women.volleybox.net/it/as-gulliver-novi-t13857
    '11528': 'https://www.youtube.com/@a.s.novipallavolonoviligur2410',
    // AF Volley Bellalidea: https://www.youtube.com/@AFVolleyTV
    '11529': 'https://www.youtube.com/@AFVolleyTV',
    // Iseo Volley: https://www.youtube.com/channel/UCP0-Tm9jUl9G4gvT196o2gQ
    '11532': 'https://www.youtube.com/channel/UCP0-Tm9jUl9G4gvT196o2gQ',
    // Pallavolo Cernusco: https://www.youtube.com/@PallavoloCernusco
    '11534': 'https://www.youtube.com/@PallavoloCernusco',
    // G.S. CAGLIERO MI: https://www.gscagliero.it/
    '11536': 'https://www.youtube.com/@VolleyCagliero',
    // Net Volley Cinisello: https://www.youtube.com/watch?v=JxuDuswdFUg
    '11537': 'https://www.youtube.com/channel/UC5QeSAvySBJSz4o3yklv0dw',
    // Desio Volley Brianza: https://www.youtube.com/channel/UCOG92hAr9u374AtN1OM3Qkw
    '11538': 'https://www.youtube.com/channel/UCOG92hAr9u374AtN1OM3Qkw',
    // DAO DELTA TORREFRANCA TN: https://torrefrancavolley.it/
    '11539': 'https://www.youtube.com/@Torrefrancavolley',
    // Volley Aquila Spilimbergo: https://www.youtube.com/@volleyaquilaspilimbergo
    '11544': 'https://www.youtube.com/@volleyaquilaspilimbergo',
    // AS Corlo Volley: https://www.youtube.com/@ASCorloVolley
    '11546': 'https://www.youtube.com/@ASCorloVolley',
    // Saturno Volley: https://www.youtube.com/@SaturnoVolley
    '11547': 'https://www.youtube.com/@SaturnoVolley',
    // KIKLOS IDEA VOLLEY BELLARIA IM: https://www.dinamovolley.it/
    '11548': 'https://www.youtube.com/channel/UC15HgVeFUgFcdE359PhZdnw',
    // Porcari Volley: https://www.youtube.com/@porcarivolley9395
    '11552': 'https://www.youtube.com/@porcarivolley9395',
    // Pallavolo Pomezia: https://www.youtube.com/watch?v=-7cCM4Ja9A4
    '11555': 'https://www.youtube.com/channel/UCrt8c_89ZAzOlPrkEuLY5PQ',
    // Poolstars Volley Roma: https://www.youtube.com/@asdpoolstarsvolley6269
    '11556': 'https://www.youtube.com/@asdpoolstarsvolley6269',
    // Facile Rent Molinari Napoli: https://www.youtube.com/watch?v=BwyUvBOKXpU
    '11557': 'https://www.youtube.com/channel/UCskV5hkEi8Keqox9I6iNMRQ',
    // Volley Trani: https://www.youtube.com/@AdriaticaTrani
    '11560': 'https://www.youtube.com/@AdriaticaTrani',
    // Volley Oria: https://www.youtube.com/@VolleyOria
    '11561': 'https://www.youtube.com/@VolleyOria',
    // New Amando Jonica Volley: https://www.youtube.com/@NEWAMANDOJONICAVOLLEY
    '11564': 'https://www.youtube.com/@NEWAMANDOJONICAVOLLEY',
    // CUS Cagliari: https://www.youtube.com/watch?v=T19JrD4q5m4
    '11565': 'https://www.youtube.com/@CUSCagliariOfficial',
    // In-Volley Chieri Cambiano: https://www.youtube.com/channel/UC4i08yIROwkbNmyhH84Kxbw
    '11611': 'https://www.youtube.com/channel/UC4i08yIROwkbNmyhH84Kxbw',
    // CHORUSLIFE VOLLEY BERGAMO BG: https://www.volleybergamo1991.it/
    '11612': 'https://www.youtube.com/channel/UCIcScoLzPoQwpbxiH_E3TnA',
    // VALENTINO RICCI IMOCO VOLL. TV: https://imocovolley.it/
    '11618': 'https://www.youtube.com/channel/UCbn-wUbxcw51VchCcXF0BqA',
    // Fusion Team Volley: https://www.youtube.com/watch?v=ujSggb-trEc
    '11619': 'https://www.youtube.com/@fusionteamvolley',
    // Arena Volley Team Verona B: https://women.volleybox.net/it/arena-volley-team-verona-b-t24777
    '11620': 'https://www.youtube.com/@cdav1969',
    // GIORGIO PERI GROSSETO GR: https://pallavologrosseto.it/
    '11628': 'https://www.youtube.com/@pallavologrosseto',
    // Trestina Volley: https://www.youtube.com/@TrestinaVolley/streams
    '11631': 'https://www.youtube.com/@TrestinaVolley',
    // Aprilia Volley Number One: https://www.youtube.com/c/giovolleyaprilia/about
    '11634': 'https://www.youtube.com/@apriliavolleynumberone',
    // Volley Anguillara: https://www.youtube.com/channel/UCb-H9QSz2_PkTkRGmc4komw
    '11635': 'https://www.youtube.com/channel/UCb-H9QSz2_PkTkRGmc4komw',
    // Academy Volley Gioia: https://www.youtube.com/watch?v=-iLjrcmpIL4
    '11644': 'https://www.youtube.com/channel/UCseaV75ZUVZD1ZTC__b8e8g',
    // Ciclope Volley Bronte: https://www.youtube.com/@CiclopeVolleyBronte
    '11650': 'https://www.youtube.com/@CiclopeVolleyBronte',
    // Messina Volley: https://www.youtube.com/@messinavolley/videos
    '11651': 'https://www.youtube.com/@messinavolley',
    // Volley Terrasini: https://www.youtube.com/@volleyterrasini/streams
    '11652': 'https://www.youtube.com/@volleyterrasini',
    // Volley Metauria: https://www.youtube.com/@VolleyMetauria
    '11673': 'https://www.youtube.com/@VolleyMetauria',
    // Volley Palermo: https://www.youtube.com/channel/UCW4Qb7L79IjJviljluqOtiw
    '11682': 'https://www.youtube.com/channel/UCW4Qb7L79IjJviljluqOtiw',
  },
};

export function getClubChannelUrl(competition: string, teamId: string | undefined, date: string): string | undefined {
  const [year, month] = date.split('-').map(Number);
  if ((month >= 8 ? year : year - 1) !== 2026 || !teamId) return undefined;
  if (!Object.prototype.hasOwnProperty.call(clubChannels, competition) || !Object.prototype.hasOwnProperty.call(clubChannels[competition], teamId)) return undefined;
  return clubChannels[competition][teamId];
}
