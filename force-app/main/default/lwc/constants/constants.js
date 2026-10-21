const countriesWithFlags = {
  countries : [
    { "name": "Afghanistan", "officialName": "Islamic Republic of Afghanistan", "iso2": "AF", "iso3": "AFG", "region": "Asia", "subregion": "Southern Asia", "flagEmoji": "🇦🇫", "flagSvg": "https://flagcdn.com/af.svg", "flagPng_256": "https://flagcdn.com/w2560/af.png" },
    { "name": "Albania", "officialName": "Republic of Albania", "iso2": "AL", "iso3": "ALB", "region": "Europe", "subregion": "Southern Europe", "flagEmoji": "🇦🇱", "flagSvg": "https://flagcdn.com/al.svg", "flagPng_256": "https://flagcdn.com/w2560/al.png" },
    { "name": "Algeria", "officialName": "People's Democratic Republic of Algeria", "iso2": "DZ", "iso3": "DZA", "region": "Africa", "subregion": "Northern Africa", "flagEmoji": "🇩🇿", "flagSvg": "https://flagcdn.com/dz.svg", "flagPng_256": "https://flagcdn.com/w2560/dz.png" },
    { "name": "Andorra", "officialName": "Principality of Andorra", "iso2": "AD", "iso3": "AND", "region": "Europe", "subregion": "Southern Europe", "flagEmoji": "🇦🇩", "flagSvg": "https://flagcdn.com/ad.svg", "flagPng_256": "https://flagcdn.com/w2560/ad.png" },
    { "name": "Angola", "officialName": "Republic of Angola", "iso2": "AO", "iso3": "AGO", "region": "Africa", "subregion": "Middle Africa", "flagEmoji": "🇦🇴", "flagSvg": "https://flagcdn.com/ao.svg", "flagPng_256": "https://flagcdn.com/w2560/ao.png" },
    { "name": "Argentina", "officialName": "Argentine Republic", "iso2": "AR", "iso3": "ARG", "region": "Americas", "subregion": "South America", "flagEmoji": "🇦🇷", "flagSvg": "https://flagcdn.com/ar.svg", "flagPng_256": "https://flagcdn.com/w2560/ar.png" },
    { "name": "Armenia", "officialName": "Republic of Armenia", "iso2": "AM", "iso3": "ARM", "region": "Asia", "subregion": "Western Asia", "flagEmoji": "🇦🇲", "flagSvg": "https://flagcdn.com/am.svg", "flagPng_256": "https://flagcdn.com/w2560/am.png" },
    { "name": "Australia", "officialName": "Commonwealth of Australia", "iso2": "AU", "iso3": "AUS", "region": "Oceania", "subregion": "Australia and New Zealand", "flagEmoji": "🇦🇺", "flagSvg": "https://flagcdn.com/au.svg", "flagPng_256": "https://flagcdn.com/w2560/au.png" },
    { "name": "Austria", "officialName": "Republic of Austria", "iso2": "AT", "iso3": "AUT", "region": "Europe", "subregion": "Western Europe", "flagEmoji": "🇦🇹", "flagSvg": "https://flagcdn.com/at.svg", "flagPng_256": "https://flagcdn.com/w2560/at.png" },
    { "name": "Azerbaijan", "officialName": "Republic of Azerbaijan", "iso2": "AZ", "iso3": "AZE", "region": "Asia", "subregion": "Western Asia", "flagEmoji": "🇦🇿", "flagSvg": "https://flagcdn.com/az.svg", "flagPng_256": "https://flagcdn.com/w2560/az.png" },

    { "name": "Bangladesh", "officialName": "People's Republic of Bangladesh", "iso2": "BD", "iso3": "BGD", "region": "Asia", "subregion": "Southern Asia", "flagEmoji": "🇧🇩", "flagSvg": "https://flagcdn.com/bd.svg", "flagPng_256": "https://flagcdn.com/w2560/bd.png" },
    { "name": "Belarus", "officialName": "Republic of Belarus", "iso2": "BY", "iso3": "BLR", "region": "Europe", "subregion": "Eastern Europe", "flagEmoji": "🇧🇾", "flagSvg": "https://flagcdn.com/by.svg", "flagPng_256": "https://flagcdn.com/w2560/by.png" },
    { "name": "Belgium", "officialName": "Kingdom of Belgium", "iso2": "BE", "iso3": "BEL", "region": "Europe", "subregion": "Western Europe", "flagEmoji": "🇧🇪", "flagSvg": "https://flagcdn.com/be.svg", "flagPng_256": "https://flagcdn.com/w2560/be.png" },
    { "name": "Belize", "officialName": "Belize", "iso2": "BZ", "iso3": "BLZ", "region": "Americas", "subregion": "Central America", "flagEmoji": "🇧🇿", "flagSvg": "https://flagcdn.com/bz.svg", "flagPng_256": "https://flagcdn.com/w2560/bz.png" },
    { "name": "Benin", "officialName": "Republic of Benin", "iso2": "BJ", "iso3": "BEN", "region": "Africa", "subregion": "Western Africa", "flagEmoji": "🇧🇯", "flagSvg": "https://flagcdn.com/bj.svg", "flagPng_256": "https://flagcdn.com/w2560/bj.png" },
    { "name": "Bhutan", "officialName": "Kingdom of Bhutan", "iso2": "BT", "iso3": "BTN", "region": "Asia", "subregion": "Southern Asia", "flagEmoji": "🇧🇹", "flagSvg": "https://flagcdn.com/bt.svg", "flagPng_256": "https://flagcdn.com/w2560/bt.png" },
    { "name": "Bolivia", "officialName": "Plurinational State of Bolivia", "iso2": "BO", "iso3": "BOL", "region": "Americas", "subregion": "South America", "flagEmoji": "🇧🇴", "flagSvg": "https://flagcdn.com/bo.svg", "flagPng_256": "https://flagcdn.com/w2560/bo.png" },
    { "name": "Bosnia and Herzegovina", "officialName": "Bosnia and Herzegovina", "iso2": "BA", "iso3": "BIH", "region": "Europe", "subregion": "Southern Europe", "flagEmoji": "🇧🇦", "flagSvg": "https://flagcdn.com/ba.svg", "flagPng_256": "https://flagcdn.com/w2560/ba.png" },
    { "name": "Botswana", "officialName": "Republic of Botswana", "iso2": "BW", "iso3": "BWA", "region": "Africa", "subregion": "Southern Africa", "flagEmoji": "🇧🇼", "flagSvg": "https://flagcdn.com/bw.svg", "flagPng_256": "https://flagcdn.com/w2560/bw.png" },
    { "name": "Brazil", "officialName": "Federative Republic of Brazil", "iso2": "BR", "iso3": "BRA", "region": "Americas", "subregion": "South America", "flagEmoji": "🇧🇷", "flagSvg": "https://flagcdn.com/br.svg", "flagPng_256": "https://flagcdn.com/w2560/br.png" },

    { "name": "Bulgaria", "officialName": "Republic of Bulgaria", "iso2": "BG", "iso3": "BGR", "region": "Europe", "subregion": "Eastern Europe", "flagEmoji": "🇧🇬", "flagSvg": "https://flagcdn.com/bg.svg", "flagPng_256": "https://flagcdn.com/w2560/bg.png" },
    { "name": "Burkina Faso", "officialName": "Burkina Faso", "iso2": "BF", "iso3": "BFA", "region": "Africa", "subregion": "Western Africa", "flagEmoji": "🇧🇫", "flagSvg": "https://flagcdn.com/bf.svg", "flagPng_256": "https://flagcdn.com/w2560/bf.png" },
    { "name": "Burundi", "officialName": "Republic of Burundi", "iso2": "BI", "iso3": "BDI", "region": "Africa", "subregion": "Eastern Africa", "flagEmoji": "🇧🇮", "flagSvg": "https://flagcdn.com/bi.svg", "flagPng_256": "https://flagcdn.com/w2560/bi.png" },

    { "name": "Cambodia", "officialName": "Kingdom of Cambodia", "iso2": "KH", "iso3": "KHM", "region": "Asia", "subregion": "South-Eastern Asia", "flagEmoji": "🇰🇭", "flagSvg": "https://flagcdn.com/kh.svg", "flagPng_256": "https://flagcdn.com/w2560/kh.png" },
    { "name": "Cameroon", "officialName": "Republic of Cameroon", "iso2": "CM", "iso3": "CMR", "region": "Africa", "subregion": "Middle Africa", "flagEmoji": "🇨🇲", "flagSvg": "https://flagcdn.com/cm.svg", "flagPng_256": "https://flagcdn.com/w2560/cm.png" },
    { "name": "Canada", "officialName": "Canada", "iso2": "CA", "iso3": "CAN", "region": "Americas", "subregion": "North America", "flagEmoji": "🇨🇦", "flagSvg": "https://flagcdn.com/ca.svg", "flagPng_256": "https://flagcdn.com/w2560/ca.png" },
    { "name": "Chile", "officialName": "Republic of Chile", "iso2": "CL", "iso3": "CHL", "region": "Americas", "subregion": "South America", "flagEmoji": "🇨🇱", "flagSvg": "https://flagcdn.com/cl.svg", "flagPng_256": "https://flagcdn.com/w2560/cl.png" },
    { "name": "China", "officialName": "People's Republic of China", "iso2": "CN", "iso3": "CHN", "region": "Asia", "subregion": "Eastern Asia", "flagEmoji": "🇨🇳", "flagSvg": "https://flagcdn.com/cn.svg", "flagPng_256": "https://flagcdn.com/w2560/cn.png" },
    { "name": "Colombia", "officialName": "Republic of Colombia", "iso2": "CO", "iso3": "COL", "region": "Americas", "subregion": "South America", "flagEmoji": "🇨🇴", "flagSvg": "https://flagcdn.com/co.svg", "flagPng_256": "https://flagcdn.com/w2560/co.png" },
    { "name": "Costa Rica", "officialName": "Republic of Costa Rica", "iso2": "CR", "iso3": "CRI", "region": "Americas", "subregion": "Central America", "flagEmoji": "🇨🇷", "flagSvg": "https://flagcdn.com/cr.svg", "flagPng_256": "https://flagcdn.com/w2560/cr.png" },
    { "name": "Croatia", "officialName": "Republic of Croatia", "iso2": "HR", "iso3": "HRV", "region": "Europe", "subregion": "Southern Europe", "flagEmoji": "🇭🇷", "flagSvg": "https://flagcdn.com/hr.svg", "flagPng_256": "https://flagcdn.com/w2560/hr.png" },
    { "name": "Cuba", "officialName": "Republic of Cuba", "iso2": "CU", "iso3": "CUB", "region": "Americas", "subregion": "Caribbean", "flagEmoji": "🇨🇺", "flagSvg": "https://flagcdn.com/cu.svg", "flagPng_256": "https://flagcdn.com/w2560/cu.png" },

    { "name": "Czechia", "officialName": "Czech Republic (Czechia)", "iso2": "CZ", "iso3": "CZE", "region": "Europe", "subregion": "Central Europe", "flagEmoji": "🇨🇿", "flagSvg": "https://flagcdn.com/cz.svg", "flagPng_256": "https://flagcdn.com/w2560/cz.png" },
    { "name": "Denmark", "officialName": "Kingdom of Denmark", "iso2": "DK", "iso3": "DNK", "region": "Europe", "subregion": "Northern Europe", "flagEmoji": "🇩🇰", "flagSvg": "https://flagcdn.com/dk.svg", "flagPng_256": "https://flagcdn.com/w2560/dk.png" },
    { "name": "Dominican Republic", "officialName": "Dominican Republic", "iso2": "DO", "iso3": "DOM", "region": "Americas", "subregion": "Caribbean", "flagEmoji": "🇩🇴", "flagSvg": "https://flagcdn.com/do.svg", "flagPng_256": "https://flagcdn.com/w2560/do.png" },

    { "name": "Ecuador", "officialName": "Republic of Ecuador", "iso2": "EC", "iso3": "ECU", "region": "Americas", "subregion": "South America", "flagEmoji": "🇪🇨", "flagSvg": "https://flagcdn.com/ec.svg", "flagPng_256": "https://flagcdn.com/w2560/ec.png" },
    { "name": "Egypt", "officialName": "Arab Republic of Egypt", "iso2": "EG", "iso3": "EGY", "region": "Africa", "subregion": "Northern Africa", "flagEmoji": "🇪🇬", "flagSvg": "https://flagcdn.com/eg.svg", "flagPng_256": "https://flagcdn.com/w2560/eg.png" },
    { "name": "El Salvador", "officialName": "Republic of El Salvador", "iso2": "SV", "iso3": "SLV", "region": "Americas", "subregion": "Central America", "flagEmoji": "🇸🇻", "flagSvg": "https://flagcdn.com/sv.svg", "flagPng_256": "https://flagcdn.com/w2560/sv.png" },
    { "name": "Estonia", "officialName": "Republic of Estonia", "iso2": "EE", "iso3": "EST", "region": "Europe", "subregion": "Northern Europe", "flagEmoji": "🇪🇪", "flagSvg": "https://flagcdn.com/ee.svg", "flagPng_256": "https://flagcdn.com/w2560/ee.png" },
    { "name": "Ethiopia", "officialName": "Federal Democratic Republic of Ethiopia", "iso2": "ET", "iso3": "ETH", "region": "Africa", "subregion": "Eastern Africa", "flagEmoji": "🇪🇹", "flagSvg": "https://flagcdn.com/et.svg", "flagPng_256": "https://flagcdn.com/w2560/et.png" },

    { "name": "Finland", "officialName": "Republic of Finland", "iso2": "FI", "iso3": "FIN", "region": "Europe", "subregion": "Northern Europe", "flagEmoji": "🇫🇮", "flagSvg": "https://flagcdn.com/fi.svg", "flagPng_256": "https://flagcdn.com/w2560/fi.png" },
    { "name": "France", "officialName": "French Republic", "iso2": "FR", "iso3": "FRA", "region": "Europe", "subregion": "Western Europe", "flagEmoji": "🇫🇷", "flagSvg": "https://flagcdn.com/fr.svg", "flagPng_256": "https://flagcdn.com/w2560/fr.png" },
    { "name": "Gabon", "officialName": "Gabonese Republic", "iso2": "GA", "iso3": "GAB", "region": "Africa", "subregion": "Middle Africa", "flagEmoji": "🇬🇦", "flagSvg": "https://flagcdn.com/ga.svg", "flagPng_256": "https://flagcdn.com/w2560/ga.png" },
    { "name": "Georgia", "officialName": "Georgia", "iso2": "GE", "iso3": "GEO", "region": "Asia", "subregion": "Western Asia", "flagEmoji": "🇬🇪", "flagSvg": "https://flagcdn.com/ge.svg", "flagPng_256": "https://flagcdn.com/w2560/ge.png" },
    { "name": "Germany", "officialName": "Federal Republic of Germany", "iso2": "DE", "iso3": "DEU", "region": "Europe", "subregion": "Western Europe", "flagEmoji": "🇩🇪", "flagSvg": "https://flagcdn.com/de.svg", "flagPng_256": "https://flagcdn.com/w2560/de.png" },

    { "name": "Ghana", "officialName": "Republic of Ghana", "iso2": "GH", "iso3": "GHA", "region": "Africa", "subregion": "Western Africa", "flagEmoji": "🇬🇭", "flagSvg": "https://flagcdn.com/gh.svg", "flagPng_256": "https://flagcdn.com/w2560/gh.png" },
    { "name": "Greece", "officialName": "Hellenic Republic", "iso2": "GR", "iso3": "GRC", "region": "Europe", "subregion": "Southern Europe", "flagEmoji": "🇬🇷", "flagSvg": "https://flagcdn.com/gr.svg", "flagPng_256": "https://flagcdn.com/w2560/gr.png" },
    { "name": "Guatemala", "officialName": "Republic of Guatemala", "iso2": "GT", "iso3": "GTM", "region": "Americas", "subregion": "Central America", "flagEmoji": "🇬🇹", "flagSvg": "https://flagcdn.com/gt.svg", "flagPng_256": "https://flagcdn.com/w2560/gt.png" },
    { "name": "Honduras", "officialName": "Republic of Honduras", "iso2": "HN", "iso3": "HND", "region": "Americas", "subregion": "Central America", "flagEmoji": "🇭🇳", "flagSvg": "https://flagcdn.com/hn.svg", "flagPng_256": "https://flagcdn.com/w2560/hn.png" },
    { "name": "Hungary", "officialName": "Hungary", "iso2": "HU", "iso3": "HUN", "region": "Europe", "subregion": "Central Europe", "flagEmoji": "🇭🇺", "flagSvg": "https://flagcdn.com/hu.svg", "flagPng_256": "https://flagcdn.com/w2560/hu.png" },

    { "name": "Iceland", "officialName": "Republic of Iceland", "iso2": "IS", "iso3": "ISL", "region": "Europe", "subregion": "Northern Europe", "flagEmoji": "🇮🇸", "flagSvg": "https://flagcdn.com/is.svg", "flagPng_256": "https://flagcdn.com/w2560/is.png" },
    { "name": "India", "officialName": "Republic of India", "iso2": "IN", "iso3": "IND", "region": "Asia", "subregion": "Southern Asia", "flagEmoji": "🇮🇳", "flagSvg": "https://flagcdn.com/in.svg", "flagPng_256": "https://flagcdn.com/w2560/in.png" },
    { "name": "Indonesia", "officialName": "Republic of Indonesia", "iso2": "ID", "iso3": "IDN", "region": "Asia", "subregion": "South-Eastern Asia", "flagEmoji": "🇮🇩", "flagSvg": "https://flagcdn.com/id.svg", "flagPng_256": "https://flagcdn.com/w2560/id.png" },
    { "name": "Iran", "officialName": "Islamic Republic of Iran", "iso2": "IR", "iso3": "IRN", "region": "Asia", "subregion": "Southern Asia", "flagEmoji": "🇮🇷", "flagSvg": "https://flagcdn.com/ir.svg", "flagPng_256": "https://flagcdn.com/w2560/ir.png" },
    { "name": "Iraq", "officialName": "Republic of Iraq", "iso2": "IQ", "iso3": "IRQ", "region": "Asia", "subregion": "Western Asia", "flagEmoji": "🇮🇶", "flagSvg": "https://flagcdn.com/iq.svg", "flagPng_256": "https://flagcdn.com/w2560/iq.png" },

    { "name": "Ireland", "officialName": "Ireland", "iso2": "IE", "iso3": "IRL", "region": "Europe", "subregion": "Northern Europe", "flagEmoji": "🇮🇪", "flagSvg": "https://flagcdn.com/ie.svg", "flagPng_256": "https://flagcdn.com/w2560/ie.png" },
    { "name": "Israel", "officialName": "State of Israel", "iso2": "IL", "iso3": "ISR", "region": "Asia", "subregion": "Western Asia", "flagEmoji": "🇮🇱", "flagSvg": "https://flagcdn.com/il.svg", "flagPng_256": "https://flagcdn.com/w2560/il.png" },
    { "name": "Italy", "officialName": "Italian Republic", "iso2": "IT", "iso3": "ITA", "region": "Europe", "subregion": "Southern Europe", "flagEmoji": "🇮🇹", "flagSvg": "https://flagcdn.com/it.svg", "flagPng_256": "https://flagcdn.com/w2560/it.png" },

    { "name": "Jamaica", "officialName": "Jamaica", "iso2": "JM", "iso3": "JAM", "region": "Americas", "subregion": "Caribbean", "flagEmoji": "🇯🇲", "flagSvg": "https://flagcdn.com/jm.svg", "flagPng_256": "https://flagcdn.com/w2560/jm.png" },
    { "name": "Japan", "officialName": "Japan", "iso2": "JP", "iso3": "JPN", "region": "Asia", "subregion": "Eastern Asia", "flagEmoji": "🇯🇵", "flagSvg": "https://flagcdn.com/jp.svg", "flagPng_256": "https://flagcdn.com/w2560/jp.png" },
    { "name": "Jordan", "officialName": "Hashemite Kingdom of Jordan", "iso2": "JO", "iso3": "JOR", "region": "Asia", "subregion": "Western Asia", "flagEmoji": "🇯🇴", "flagSvg": "https://flagcdn.com/jo.svg", "flagPng_256": "https://flagcdn.com/w2560/jo.png" },

    { "name": "Kenya", "officialName": "Republic of Kenya", "iso2": "KE", "iso3": "KEN", "region": "Africa", "subregion": "Eastern Africa", "flagEmoji": "🇰🇪", "flagSvg": "https://flagcdn.com/ke.svg", "flagPng_256": "https://flagcdn.com/w2560/ke.png" },
    { "name": "Kuwait", "officialName": "State of Kuwait", "iso2": "KW", "iso3": "KWT", "region": "Asia", "subregion": "Western Asia", "flagEmoji": "🇰🇼", "flagSvg": "https://flagcdn.com/kw.svg", "flagPng_256": "https://flagcdn.com/w2560/kw.png" },
    { "name": "Kyrgyzstan", "officialName": "Kyrgyz Republic", "iso2": "KG", "iso3": "KGZ", "region": "Asia", "subregion": "Central Asia", "flagEmoji": "🇰🇬", "flagSvg": "https://flagcdn.com/kg.svg", "flagPng_256": "https://flagcdn.com/w2560/kg.png" },

    { "name": "Laos", "officialName": "Lao People's Democratic Republic", "iso2": "LA", "iso3": "LAO", "region": "Asia", "subregion": "South-Eastern Asia", "flagEmoji": "🇱🇦", "flagSvg": "https://flagcdn.com/la.svg", "flagPng_256": "https://flagcdn.com/w2560/la.png" },
    { "name": "Latvia", "officialName": "Republic of Latvia", "iso2": "LV", "iso3": "LVA", "region": "Europe", "subregion": "Northern Europe", "flagEmoji": "🇱🇻", "flagSvg": "https://flagcdn.com/lv.svg", "flagPng_256": "https://flagcdn.com/w2560/lv.png" },
    { "name": "Lebanon", "officialName": "Lebanese Republic", "iso2": "LB", "iso3": "LBN", "region": "Asia", "subregion": "Western Asia", "flagEmoji": "🇱🇧", "flagSvg": "https://flagcdn.com/lb.svg", "flagPng_256": "https://flagcdn.com/w2560/lb.png" },

    { "name": "Lithuania", "officialName": "Republic of Lithuania", "iso2": "LT", "iso3": "LTU", "region": "Europe", "subregion": "Northern Europe", "flagEmoji": "🇱🇹", "flagSvg": "https://flagcdn.com/lt.svg", "flagPng_256": "https://flagcdn.com/w2560/lt.png" },
    { "name": "Luxembourg", "officialName": "Grand Duchy of Luxembourg", "iso2": "LU", "iso3": "LUX", "region": "Europe", "subregion": "Western Europe", "flagEmoji": "🇱🇺", "flagSvg": "https://flagcdn.com/lu.svg", "flagPng_256": "https://flagcdn.com/w2560/lu.png" },

    { "name": "Madagascar", "officialName": "Republic of Madagascar", "iso2": "MG", "iso3": "MDG", "region": "Africa", "subregion": "Eastern Africa", "flagEmoji": "🇲🇬", "flagSvg": "https://flagcdn.com/mg.svg", "flagPng_256": "https://flagcdn.com/w2560/mg.png" },
    { "name": "Malawi", "officialName": "Republic of Malawi", "iso2": "MW", "iso3": "MWI", "region": "Africa", "subregion": "Eastern Africa", "flagEmoji": "🇲🇼", "flagSvg": "https://flagcdn.com/mw.svg", "flagPng_256": "https://flagcdn.com/w2560/mw.png" },
    { "name": "Malaysia", "officialName": "Malaysia", "iso2": "MY", "iso3": "MYS", "region": "Asia", "subregion": "South-Eastern Asia", "flagEmoji": "🇲🇾", "flagSvg": "https://flagcdn.com/my.svg", "flagPng_256": "https://flagcdn.com/w2560/my.png" },
    { "name": "Mexico", "officialName": "United Mexican States", "iso2": "MX", "iso3": "MEX", "region": "Americas", "subregion": "North America", "flagEmoji": "🇲🇽", "flagSvg": "https://flagcdn.com/mx.svg", "flagPng_256": "https://flagcdn.com/w2560/mx.png" },
    { "name": "Moldova", "officialName": "Republic of Moldova", "iso2": "MD", "iso3": "MDA", "region": "Europe", "subregion": "Eastern Europe", "flagEmoji": "🇲🇩", "flagSvg": "https://flagcdn.com/md.svg", "flagPng_256": "https://flagcdn.com/w2560/md.png" },

    { "name": "Mongolia", "officialName": "Mongolia", "iso2": "MN", "iso3": "MNG", "region": "Asia", "subregion": "Eastern Asia", "flagEmoji": "🇲🇳", "flagSvg": "https://flagcdn.com/mn.svg", "flagPng_256": "https://flagcdn.com/w2560/mn.png" },
    { "name": "Morocco", "officialName": "Kingdom of Morocco", "iso2": "MA", "iso3": "MAR", "region": "Africa", "subregion": "Northern Africa", "flagEmoji": "🇲🇦", "flagSvg": "https://flagcdn.com/ma.svg", "flagPng_256": "https://flagcdn.com/w2560/ma.png" },
    { "name": "Mozambique", "officialName": "Republic of Mozambique", "iso2": "MZ", "iso3": "MOZ", "region": "Africa", "subregion": "Eastern Africa", "flagEmoji": "🇲🇿", "flagSvg": "https://flagcdn.com/mz.svg", "flagPng_256": "https://flagcdn.com/w2560/mz.png" },

    { "name": "Nepal", "officialName": "Federal Democratic Republic of Nepal", "iso2": "NP", "iso3": "NPL", "region": "Asia", "subregion": "Southern Asia", "flagEmoji": "🇳🇵", "flagSvg": "https://flagcdn.com/np.svg", "flagPng_256": "https://flagcdn.com/w2560/np.png" },
    { "name": "Netherlands", "officialName": "Kingdom of the Netherlands", "iso2": "NL", "iso3": "NLD", "region": "Europe", "subregion": "Western Europe", "flagEmoji": "🇳🇱", "flagSvg": "https://flagcdn.com/nl.svg", "flagPng_256": "https://flagcdn.com/w2560/nl.png" },
    { "name": "New Zealand", "officialName": "New Zealand", "iso2": "NZ", "iso3": "NZL", "region": "Oceania", "subregion": "Australia and New Zealand", "flagEmoji": "🇳🇿", "flagSvg": "https://flagcdn.com/nz.svg", "flagPng_256": "https://flagcdn.com/w2560/nz.png" },
    { "name": "Nicaragua", "officialName": "Republic of Nicaragua", "iso2": "NI", "iso3": "NIC", "region": "Americas", "subregion": "Central America", "flagEmoji": "🇳🇮", "flagSvg": "https://flagcdn.com/ni.svg", "flagPng_256": "https://flagcdn.com/w2560/ni.png" },
    { "name": "Nigeria", "officialName": "Federal Republic of Nigeria", "iso2": "NG", "iso3": "NGA", "region": "Africa", "subregion": "Western Africa", "flagEmoji": "🇳🇬", "flagSvg": "https://flagcdn.com/ng.svg", "flagPng_256": "https://flagcdn.com/w2560/ng.png" },

    { "name": "North Macedonia", "officialName": "Republic of North Macedonia", "iso2": "MK", "iso3": "MKD", "region": "Europe", "subregion": "Southern Europe", "flagEmoji": "🇲🇰", "flagSvg": "https://flagcdn.com/mk.svg", "flagPng_256": "https://flagcdn.com/w2560/mk.png" },
    { "name": "Norway", "officialName": "Kingdom of Norway", "iso2": "NO", "iso3": "NOR", "region": "Europe", "subregion": "Northern Europe", "flagEmoji": "🇳🇴", "flagSvg": "https://flagcdn.com/no.svg", "flagPng_256": "https://flagcdn.com/w2560/no.png" },

    { "name": "Pakistan", "officialName": "Islamic Republic of Pakistan", "iso2": "PK", "iso3": "PAK", "region": "Asia", "subregion": "Southern Asia", "flagEmoji": "🇵🇰", "flagSvg": "https://flagcdn.com/pk.svg", "flagPng_256": "https://flagcdn.com/w2560/pk.png" },
    { "name": "Panama", "officialName": "Republic of Panama", "iso2": "PA", "iso3": "PAN", "region": "Americas", "subregion": "Central America", "flagEmoji": "🇵🇦", "flagSvg": "https://flagcdn.com/pa.svg", "flagPng_256": "https://flagcdn.com/w2560/pa.png" },
    { "name": "Paraguay", "officialName": "Republic of Paraguay", "iso2": "PY", "iso3": "PRY", "region": "Americas", "subregion": "South America", "flagEmoji": "🇵🇾", "flagSvg": "https://flagcdn.com/py.svg", "flagPng_256": "https://flagcdn.com/w2560/py.png" },
    { "name": "Peru", "officialName": "Republic of Peru", "iso2": "PE", "iso3": "PER", "region": "Americas", "subregion": "South America", "flagEmoji": "🇵🇪", "flagSvg": "https://flagcdn.com/pe.svg", "flagPng_256": "https://flagcdn.com/w2560/pe.png" },
    { "name": "Philippines", "officialName": "Republic of the Philippines", "iso2": "PH", "iso3": "PHL", "region": "Asia", "subregion": "South-Eastern Asia", "flagEmoji": "🇵🇭", "flagSvg": "https://flagcdn.com/ph.svg", "flagPng_256": "https://flagcdn.com/w2560/ph.png" },

    { "name": "Poland", "officialName": "Republic of Poland", "iso2": "PL", "iso3": "POL", "region": "Europe", "subregion": "Central Europe", "flagEmoji": "🇵🇱", "flagSvg": "https://flagcdn.com/pl.svg", "flagPng_256": "https://flagcdn.com/w2560/pl.png" },
    { "name": "Portugal", "officialName": "Portuguese Republic", "iso2": "PT", "iso3": "PRT", "region": "Europe", "subregion": "Southern Europe", "flagEmoji": "🇵🇹", "flagSvg": "https://flagcdn.com/pt.svg", "flagPng_256": "https://flagcdn.com/w2560/pt.png" },
    { "name": "Qatar", "officialName": "State of Qatar", "iso2": "QA", "iso3": "QAT", "region": "Asia", "subregion": "Western Asia", "flagEmoji": "🇶🇦", "flagSvg": "https://flagcdn.com/qa.svg", "flagPng_256": "https://flagcdn.com/w2560/qa.png" },

    { "name": "Romania", "officialName": "Romania", "iso2": "RO", "iso3": "ROU", "region": "Europe", "subregion": "Eastern Europe", "flagEmoji": "🇷🇴", "flagSvg": "https://flagcdn.com/ro.svg", "flagPng_256": "https://flagcdn.com/w2560/ro.png" },
    { "name": "Russia", "officialName": "Russian Federation", "iso2": "RU", "iso3": "RUS", "region": "Europe", "subregion": "Eastern Europe", "flagEmoji": "🇷🇺", "flagSvg": "https://flagcdn.com/ru.svg", "flagPng_256": "https://flagcdn.com/w2560/ru.png" },
    { "name": "Rwanda", "officialName": "Republic of Rwanda", "iso2": "RW", "iso3": "RWA", "region": "Africa", "subregion": "Eastern Africa", "flagEmoji": "🇷🇼", "flagSvg": "https://flagcdn.com/rw.svg", "flagPng_256": "https://flagcdn.com/w2560/rw.png" },

    { "name": "Saudi Arabia", "officialName": "Kingdom of Saudi Arabia", "iso2": "SA", "iso3": "SAU", "region": "Asia", "subregion": "Western Asia", "flagEmoji": "🇸🇦", "flagSvg": "https://flagcdn.com/sa.svg", "flagPng_256": "https://flagcdn.com/w2560/sa.png" },
    { "name": "Senegal", "officialName": "Republic of Senegal", "iso2": "SN", "iso3": "SEN", "region": "Africa", "subregion": "Western Africa", "flagEmoji": "🇸🇳", "flagSvg": "https://flagcdn.com/sn.svg", "flagPng_256": "https://flagcdn.com/w2560/sn.png" },
    { "name": "Serbia", "officialName": "Republic of Serbia", "iso2": "RS", "iso3": "SRB", "region": "Europe", "subregion": "Southern Europe", "flagEmoji": "🇷🇸", "flagSvg": "https://flagcdn.com/rs.svg", "flagPng_256": "https://flagcdn.com/w2560/rs.png" },
    { "name": "Singapore", "officialName": "Republic of Singapore", "iso2": "SG", "iso3": "SGP", "region": "Asia", "subregion": "South-Eastern Asia", "flagEmoji": "🇸🇬", "flagSvg": "https://flagcdn.com/sg.svg", "flagPng_256": "https://flagcdn.com/w2560/sg.png" },
    { "name": "Slovakia", "officialName": "Slovak Republic", "iso2": "SK", "iso3": "SVK", "region": "Europe", "subregion": "Central Europe", "flagEmoji": "🇸🇰", "flagSvg": "https://flagcdn.com/sk.svg", "flagPng_256": "https://flagcdn.com/w2560/sk.png" },

    { "name": "Slovenia", "officialName": "Republic of Slovenia", "iso2": "SI", "iso3": "SVN", "region": "Europe", "subregion": "Southern Europe", "flagEmoji": "🇸🇮", "flagSvg": "https://flagcdn.com/si.svg", "flagPng_256": "https://flagcdn.com/w2560/si.png" },
    { "name": "South Africa", "officialName": "Republic of South Africa", "iso2": "ZA", "iso3": "ZAF", "region": "Africa", "subregion": "Southern Africa", "flagEmoji": "🇿🇦", "flagSvg": "https://flagcdn.com/za.svg", "flagPng_256": "https://flagcdn.com/w2560/za.png" },
    { "name": "South Korea", "officialName": "Republic of Korea", "iso2": "KR", "iso3": "KOR", "region": "Asia", "subregion": "Eastern Asia", "flagEmoji": "🇰🇷", "flagSvg": "https://flagcdn.com/kr.svg", "flagPng_256": "https://flagcdn.com/w2560/kr.png" },
    { "name": "Spain", "officialName": "Kingdom of Spain", "iso2": "ES", "iso3": "ESP", "region": "Europe", "subregion": "Southern Europe", "flagEmoji": "🇪🇸", "flagSvg": "https://flagcdn.com/es.svg", "flagPng_256": "https://flagcdn.com/w2560/es.png" },
    { "name": "Sri Lanka", "officialName": "Democratic Socialist Republic of Sri Lanka", "iso2": "LK", "iso3": "LKA", "region": "Asia", "subregion": "Southern Asia", "flagEmoji": "🇱🇰", "flagSvg": "https://flagcdn.com/lk.svg", "flagPng_256": "https://flagcdn.com/w2560/lk.png" },

    { "name": "Sweden", "officialName": "Kingdom of Sweden", "iso2": "SE", "iso3": "SWE", "region": "Europe", "subregion": "Northern Europe", "flagEmoji": "🇸🇪", "flagSvg": "https://flagcdn.com/se.svg", "flagPng_256": "https://flagcdn.com/w2560/se.png" },
    { "name": "Switzerland", "officialName": "Swiss Confederation", "iso2": "CH", "iso3": "CHE", "region": "Europe", "subregion": "Western Europe", "flagEmoji": "🇨🇭", "flagSvg": "https://flagcdn.com/ch.svg", "flagPng_256": "https://flagcdn.com/w2560/ch.png" },
    { "name": "Syria", "officialName": "Syrian Arab Republic", "iso2": "SY", "iso3": "SYR", "region": "Asia", "subregion": "Western Asia", "flagEmoji": "🇸🇾", "flagSvg": "https://flagcdn.com/sy.svg", "flagPng_256": "https://flagcdn.com/w2560/sy.png" },

    { "name": "Tanzania", "officialName": "United Republic of Tanzania", "iso2": "TZ", "iso3": "TZA", "region": "Africa", "subregion": "Eastern Africa", "flagEmoji": "🇹🇿", "flagSvg": "https://flagcdn.com/tz.svg", "flagPng_256": "https://flagcdn.com/w2560/tz.png" },
    { "name": "Thailand", "officialName": "Kingdom of Thailand", "iso2": "TH", "iso3": "THA", "region": "Asia", "subregion": "South-Eastern Asia", "flagEmoji": "🇹🇭", "flagSvg": "https://flagcdn.com/th.svg", "flagPng_256": "https://flagcdn.com/w2560/th.png" },
    { "name": "Tunisia", "officialName": "Republic of Tunisia", "iso2": "TN", "iso3": "TUN", "region": "Africa", "subregion": "Northern Africa", "flagEmoji": "🇹🇳", "flagSvg": "https://flagcdn.com/tn.svg", "flagPng_256": "https://flagcdn.com/w2560/tn.png" },
    { "name": "Türkiye", "officialName": "Republic of Türkiye", "iso2": "TR", "iso3": "TUR", "region": "Asia", "subregion": "Western Asia", "flagEmoji": "🇹🇷", "flagSvg": "https://flagcdn.com/tr.svg", "flagPng_256": "https://flagcdn.com/w2560/tr.png" },
    { "name": "Uganda", "officialName": "Republic of Uganda", "iso2": "UG", "iso3": "UGA", "region": "Africa", "subregion": "Eastern Africa", "flagEmoji": "🇺🇬", "flagSvg": "https://flagcdn.com/ug.svg", "flagPng_256": "https://flagcdn.com/w2560/ug.png" },

    { "name": "Ukraine", "officialName": "Ukraine", "iso2": "UA", "iso3": "UKR", "region": "Europe", "subregion": "Eastern Europe", "flagEmoji": "🇺🇦", "flagSvg": "https://flagcdn.com/ua.svg", "flagPng_256": "https://flagcdn.com/w2560/ua.png" },
    { "name": "United Arab Emirates", "officialName": "United Arab Emirates", "iso2": "AE", "iso3": "ARE", "region": "Asia", "subregion": "Western Asia", "flagEmoji": "🇦🇪", "flagSvg": "https://flagcdn.com/ae.svg", "flagPng_256": "https://flagcdn.com/w2560/ae.png" },
    { "name": "United Kingdom", "officialName": "United Kingdom of Great Britain and Northern Ireland", "iso2": "GB", "iso3": "GBR", "region": "Europe", "subregion": "Northern Europe", "flagEmoji": "🇬🇧", "flagSvg": "https://flagcdn.com/gb.svg", "flagPng_256": "https://flagcdn.com/w2560/gb.png" },
    { "name": "United States", "officialName": "United States of America", "iso2": "US", "iso3": "USA", "region": "Americas", "subregion": "North America", "flagEmoji": "🇺🇸", "flagSvg": "https://flagcdn.com/us.svg", "flagPng_256": "https://flagcdn.com/w2560/us.png" },
    { "name": "Uruguay", "officialName": "Oriental Republic of Uruguay", "iso2": "UY", "iso3": "URY", "region": "Americas", "subregion": "South America", "flagEmoji": "🇺🇾", "flagSvg": "https://flagcdn.com/uy.svg", "flagPng_256": "https://flagcdn.com/w2560/uy.png" },

    { "name": "Uzbekistan", "officialName": "Republic of Uzbekistan", "iso2": "UZ", "iso3": "UZB", "region": "Asia", "subregion": "Central Asia", "flagEmoji": "🇺🇿", "flagSvg": "https://flagcdn.com/uz.svg", "flagPng_256": "https://flagcdn.com/w2560/uz.png" },
    { "name": "Venezuela", "officialName": "Bolivarian Republic of Venezuela", "iso2": "VE", "iso3": "VEN", "region": "Americas", "subregion": "South America", "flagEmoji": "🇻🇪", "flagSvg": "https://flagcdn.com/ve.svg", "flagPng_256": "https://flagcdn.com/w2560/ve.png" },
    { "name": "Vietnam", "officialName": "Socialist Republic of Viet Nam", "iso2": "VN", "iso3": "VNM", "region": "Asia", "subregion": "South-Eastern Asia", "flagEmoji": "🇻🇳", "flagSvg": "https://flagcdn.com/vn.svg", "flagPng_256": "https://flagcdn.com/w2560/vn.png" },
    { "name": "Zambia", "officialName": "Republic of Zambia", "iso2": "ZM", "iso3": "ZMB", "region": "Africa", "subregion": "Eastern Africa", "flagEmoji": "🇿🇲", "flagSvg": "https://flagcdn.com/zm.svg", "flagPng_256": "https://flagcdn.com/w2560/zm.png" },
    { "name": "Zimbabwe", "officialName": "Republic of Zimbabwe", "iso2": "ZW", "iso3": "ZWE", "region": "Africa", "subregion": "Southern Africa", "flagEmoji": "🇿🇼", "flagSvg": "https://flagcdn.com/zw.svg", "flagPng_256": "https://flagcdn.com/w2560/zw.png" },

    { "name": "Åland Islands", "officialName": "Åland Islands", "iso2": "AX", "iso3": "ALA", "region": "Europe", "subregion": "Northern Europe", "flagEmoji": "🇦🇽", "flagSvg": "https://flagcdn.com/ax.svg", "flagPng_256": "https://flagcdn.com/w2560/ax.png" },
    { "name": "Anguilla", "officialName": "Anguilla", "iso2": "AI", "iso3": "AIA", "region": "Americas", "subregion": "Caribbean", "flagEmoji": "🇦🇮", "flagSvg": "https://flagcdn.com/ai.svg", "flagPng_256": "https://flagcdn.com/w2560/ai.png" },
    { "name": "Antarctica", "officialName": "Antarctica", "iso2": "AQ", "iso3": "ATA", "region": "Polar", "subregion": "Antarctica", "flagEmoji": "🇦🇶", "flagSvg": "https://flagcdn.com/aq.svg", "flagPng_256": "https://flagcdn.com/w2560/aq.png" },
    { "name": "Antigua and Barbuda", "officialName": "Antigua and Barbuda", "iso2": "AG", "iso3": "ATG", "region": "Americas", "subregion": "Caribbean", "flagEmoji": "🇦🇬", "flagSvg": "https://flagcdn.com/ag.svg", "flagPng_256": "https://flagcdn.com/w2560/ag.png" },
    { "name": "Aruba", "officialName": "Aruba", "iso2": "AW", "iso3": "ABW", "region": "Americas", "subregion": "Caribbean", "flagEmoji": "🇦🇼", "flagSvg": "https://flagcdn.com/aw.svg", "flagPng_256": "https://flagcdn.com/w2560/aw.png" },
    { "name": "Bahamas", "officialName": "Commonwealth of The Bahamas", "iso2": "BS", "iso3": "BHS", "region": "Americas", "subregion": "Caribbean", "flagEmoji": "🇧🇸", "flagSvg": "https://flagcdn.com/bs.svg", "flagPng_256": "https://flagcdn.com/w2560/bs.png" },
    { "name": "Bahrain", "officialName": "Kingdom of Bahrain", "iso2": "BH", "iso3": "BHR", "region": "Asia", "subregion": "Western Asia", "flagEmoji": "🇧🇭", "flagSvg": "https://flagcdn.com/bh.svg", "flagPng_256": "https://flagcdn.com/w2560/bh.png" },
    { "name": "Barbados", "officialName": "Barbados", "iso2": "BB", "iso3": "BRB", "region": "Americas", "subregion": "Caribbean", "flagEmoji": "🇧🇧", "flagSvg": "https://flagcdn.com/bb.svg", "flagPng_256": "https://flagcdn.com/w2560/bb.png" },
    { "name": "Bermuda", "officialName": "Bermuda", "iso2": "BM", "iso3": "BMU", "region": "Americas", "subregion": "Northern America", "flagEmoji": "🇧🇲", "flagSvg": "https://flagcdn.com/bm.svg", "flagPng_256": "https://flagcdn.com/w2560/bm.png" },

    { "name": "Central African Republic", "officialName": "Central African Republic", "iso2": "CF", "iso3": "CAF", "region": "Africa", "subregion": "Middle Africa", "flagEmoji": "🇨🇫", "flagSvg": "https://flagcdn.com/cf.svg", "flagPng_256": "https://flagcdn.com/w2560/cf.png" },
    { "name": "Chad", "officialName": "Republic of Chad", "iso2": "TD", "iso3": "TCD", "region": "Africa", "subregion": "Middle Africa", "flagEmoji": "🇹🇩", "flagSvg": "https://flagcdn.com/td.svg", "flagPng_256": "https://flagcdn.com/w2560/td.png" },

    { "name": "Congo", "officialName": "Republic of the Congo", "iso2": "CG", "iso3": "COG", "region": "Africa", "subregion": "Middle Africa", "flagEmoji": "🇨🇬", "flagSvg": "https://flagcdn.com/cg.svg", "flagPng_256": "https://flagcdn.com/w2560/cg.png" },
    { "name": "Cook Islands", "officialName": "Cook Islands", "iso2": "CK", "iso3": "COK", "region": "Oceania", "subregion": "Polynesia", "flagEmoji": "🇨🇰", "flagSvg": "https://flagcdn.com/ck.svg", "flagPng_256": "https://flagcdn.com/w2560/ck.png" },

    { "name": "Cyprus", "officialName": "Republic of Cyprus", "iso2": "CY", "iso3": "CYP", "region": "Europe", "subregion": "Southern Europe", "flagEmoji": "🇨🇾", "flagSvg": "https://flagcdn.com/cy.svg", "flagPng_256": "https://flagcdn.com/w2560/cy.png" },

    { "name": "Djibouti", "officialName": "Republic of Djibouti", "iso2": "DJ", "iso3": "DJI", "region": "Africa", "subregion": "Eastern Africa", "flagEmoji": "🇩🇯", "flagSvg": "https://flagcdn.com/dj.svg", "flagPng_256": "https://flagcdn.com/w2560/dj.png" },
    { "name": "Dominica", "officialName": "Commonwealth of Dominica", "iso2": "DM", "iso3": "DMA", "region": "Americas", "subregion": "Caribbean", "flagEmoji": "🇩🇲", "flagSvg": "https://flagcdn.com/dm.svg", "flagPng_256": "https://flagcdn.com/w2560/dm.png" },

    { "name": "Equatorial Guinea", "officialName": "Republic of Equatorial Guinea", "iso2": "GQ", "iso3": "GNQ", "region": "Africa", "subregion": "Middle Africa", "flagEmoji": "🇬🇶", "flagSvg": "https://flagcdn.com/gq.svg", "flagPng_256": "https://flagcdn.com/w2560/gq.png" },
    { "name": "Eritrea", "officialName": "State of Eritrea", "iso2": "ER", "iso3": "ERI", "region": "Africa", "subregion": "Eastern Africa", "flagEmoji": "🇪🇷", "flagSvg": "https://flagcdn.com/er.svg", "flagPng_256": "https://flagcdn.com/w2560/er.png" },

    { "name": "Fiji", "officialName": "Republic of Fiji", "iso2": "FJ", "iso3": "FJI", "region": "Oceania", "subregion": "Melanesia", "flagEmoji": "🇫🇯", "flagSvg": "https://flagcdn.com/fj.svg", "flagPng_256": "https://flagcdn.com/w2560/fj.png" },

    { "name": "Gambia", "officialName": "Republic of The Gambia", "iso2": "GM", "iso3": "GMB", "region": "Africa", "subregion": "Western Africa", "flagEmoji": "🇬🇲", "flagSvg": "https://flagcdn.com/gm.svg", "flagPng_256": "https://flagcdn.com/w2560/gm.png" },

    { "name": "Greenland", "officialName": "Greenland", "iso2": "GL", "iso3": "GRL", "region": "Americas", "subregion": "Northern America", "flagEmoji": "🇬🇱", "flagSvg": "https://flagcdn.com/gl.svg", "flagPng_256": "https://flagcdn.com/w2560/gl.png" },

    { "name": "Kazakhstan", "officialName": "Republic of Kazakhstan", "iso2": "KZ", "iso3": "KAZ", "region": "Asia", "subregion": "Central Asia", "flagEmoji": "🇰🇿", "flagSvg": "https://flagcdn.com/kz.svg", "flagPng_256": "https://flagcdn.com/w2560/kz.png" },

    { "name": "Taiwan", "officialName": "Republic of China (Taiwan)", "iso2": "TW", "iso3": "TWN", "region": "Asia", "subregion": "Eastern Asia", "flagEmoji": "🇹🇼", "flagSvg": "https://flagcdn.com/tw.svg", "flagPng_256": "https://flagcdn.com/w2560/tw.png" },

    { "name": "Yemen", "officialName": "Republic of Yemen", "iso2": "YE", "iso3": "YEM", "region": "Asia", "subregion": "Western Asia", "flagEmoji": "🇾🇪", "flagSvg": "https://flagcdn.com/ye.svg", "flagPng_256": "https://flagcdn.com/w2560/ye.png" },

    { "name": "Zimbabwe", "officialName": "Republic of Zimbabwe", "iso2": "ZW", "iso3": "ZWE", "region": "Africa", "subregion": "Southern Africa", "flagEmoji": "🇿🇼", "flagSvg": "https://flagcdn.com/zw.svg", "flagPng_256": "https://flagcdn.com/w2560/zw.png" }

  ]
}

export {
 countriesWithFlags,
}

const weatherIcons = {
    sun: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" 
             stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="4"/>
            <line x1="12" y1="2" x2="12" y2="6"/>
            <line x1="12" y1="18" x2="12" y2="22"/>
            <line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/>
            <line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/>
            <line x1="2" y1="12" x2="6" y2="12"/>
            <line x1="18" y1="12" x2="22" y2="12"/>
            <line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/>
            <line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/>
        </svg>
    `,
    moon: `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 12.79
                     A9 9 0 1 1 11.21 3
                     A7 7 0 0 0 21 12.79z">
            </path>
        </svg>
    `,

    cloud: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 17a5 5 0 0 1 0-10 7 7 0 0 1 14 1h1a4 4 0 0 1 0 8h-15z"/>
        </svg>
    `,

    rain: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 16a5 5 0 0 1 0-10 7 7 0 0 1 14 1h1a4 4 0 0 1 0 8h-15z"/>
            <line x1="8" y1="20" x2="8" y2="22"/>
            <line x1="12" y1="20" x2="12" y2="22"/>
            <line x1="16" y1="20" x2="16" y2="22"/>
        </svg>
    `,

    storm: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 16a5 5 0 0 1 0-10 7 7 0 0 1 14 1h1a4 4 0 0 1 0 8h-15z"/>
            <polyline points="13 11 9 17 12 17 11 21"/>
        </svg>
    `,

    snow: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 16a5 5 0 0 1 0-10 7 7 0 0 1 14 1h1a4 4 0 0 1 0 8h-15z"/>
            <path d="M10 20l1-1m3-3l1-1m0 4l-1-1m-3-3l-1-1"/>
        </svg>
    `,

    wind: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
            stroke-linecap="round" stroke-linejoin="round">
            <path d="M2 8h12a3 3 0 1 0-3-3"/>
            <path d="M2 16h17a3 3 0 1 1-3 3"/>
        </svg>
    `,

    fog: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 16a5 5 0 0 1 0-10 7 7 0 0 1 14 1h1a4 4 0 0 1 0 8h-15z"/>
            <line x1="3" y1="19" x2="21" y2="19"/>
            <line x1="3" y1="22" x2="21" y2="22"/>
        </svg>
    `,

    night: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
            stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"/>
        </svg>
    `,

    partlyCloudy: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
            stroke-linecap="round" stroke-linejoin="round">
            <circle cx="17" cy="7" r="3"/>
            <path d="M5 17a5 5 0 0 1 0-10 7 7 0 0 1 10 2"/>
        </svg>
    `,

    heavyRain: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 16a5 5 0 0 1 0-10 7 7 0 0 1 14 1h1a4 4 0 0 1 0 8h-15z"/>
            <line x1="7" y1="18" x2="7" y2="23"/>
            <line x1="11" y1="18" x2="11" y2="23"/>
            <line x1="15" y1="18" x2="15" y2="23"/>
        </svg>
    `,

    hot: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2a4 4 0 0 1 4 4v6a4 4 0 1 1-8 0V6a4 4 0 0 1 4-4z"/>
        </svg>
    `,

    cold: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round">
            <line x1="12" y1="2" x2="12" y2="22"/>
            <line x1="8" y1="6" x2="12" y2="10"/>
            <line x1="12" y1="10" x2="16" y2="6"/>
            <line x1="8" y1="14" x2="12" y2="18"/>
            <line x1="12" y1="18" x2="16" y2="14"/>
        </svg>
    `
};

export {
 weatherIcons,
}