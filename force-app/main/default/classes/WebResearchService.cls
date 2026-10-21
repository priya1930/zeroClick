/**
 * Reads a company's own public web pages with a plain HTTP GET from Apex. No third-party API.
 * Each company domain must be listed in Remote Site Settings before Apex may call it.
 */
public with sharing class WebResearchService {

    public static final Integer PAGE_CHAR_LIMIT = 6000;
    public static final Integer CALL_TIMEOUT_MS = 20000;
    private static final Integer MAX_LINKS = 200;
    private static final String TAG = '[LeadEnrichment] ';
    private static final List<String> SUBPAGE_KEYWORDS = new List<String>{
        'about', 'team', 'leadership', 'management', 'people', 'contact', 'company', 'who-we-are', 'our-story'
    };
    private static final Set<String> FREE_EMAIL = new Set<String>{
        'gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com', 'aol.com',
        'proton.me', 'protonmail.com', 'rediffmail.com', 'live.com', 'msn.com'
    };

    public class WebPage {
        public String url;
        public String title;
        public String content;
        public Map<String, String> links = new Map<String, String>(); // link text -> absolute url
    }

    public class ResearchException extends Exception {}

    /** Downloads one page and turns it into readable text. withLinks=true also returns its links. */
    public static WebPage readPage(String url, Boolean withLinks) {
        HttpRequest req = new HttpRequest();
        req.setEndpoint(url);
        req.setMethod('GET');
        req.setHeader('Accept', 'text/html');
        req.setHeader('User-Agent', 'Mozilla/5.0 (compatible; CODM-LeadEnrichment/1.0)');
        req.setTimeout(CALL_TIMEOUT_MS);

        Long started = System.currentTimeMillis();
        HttpResponse res;
        try {
            res = new Http().send(req);
        } catch (System.CalloutException e) {
            String msg = e.getMessage() == null ? '' : e.getMessage();
            if (msg.contains('Unauthorized endpoint')) {
                throw new ResearchException('Add ' + domainOf(url) + ' to Remote Site Settings so Apex can read it.');
            }
            throw new ResearchException('Could not reach ' + url + ': ' + msg);
        }
        Integer code = res.getStatusCode();
        System.debug(LoggingLevel.INFO, TAG + 'Read ' + url + ' -> HTTP ' + code
            + ' in ' + (System.currentTimeMillis() - started) + ' ms');
        if (code < 200 || code > 299) {
            throw new ResearchException('HTTP ' + code + ' for ' + url);
        }

        String html = res.getBody() == null ? '' : res.getBody();
        WebPage p = new WebPage();
        p.url = url;
        p.title = titleOf(html);
        p.content = htmlToText(html).left(PAGE_CHAR_LIMIT);
        if (withLinks == true) {
            p.links = linksOf(html, url);
        }
        return p;
    }

    /** Picks up to max same-domain links that look like About / Team / Contact pages. */
    public static List<String> pickSubpages(WebPage home, String domain, Integer max) {
        List<String> picked = new List<String>();
        Set<String> seen = new Set<String>{ normalize(home.url) };
        for (String keyword : SUBPAGE_KEYWORDS) {
            for (String text : home.links.keySet()) {
                String href = home.links.get(text);
                String haystack = (text + ' ' + href).toLowerCase();
                if (!haystack.contains(keyword) || !href.toLowerCase().contains(domain)) {
                    continue;
                }
                if (seen.add(normalize(href))) {
                    picked.add(href);
                }
                if (picked.size() >= max) {
                    return picked;
                }
            }
        }
        return picked;
    }

    /** Domain from the website, or from a work email (free email providers are ignored). */
    public static String resolveDomain(String website, String email) {
        if (String.isNotBlank(website)) {
            String d = cleanDomain(website);
            if (String.isNotBlank(d)) {
                return d;
            }
        }
        if (String.isNotBlank(email) && email.contains('@')) {
            String d = email.substringAfter('@').trim().toLowerCase();
            if (String.isNotBlank(d) && !FREE_EMAIL.contains(d)) {
                return d;
            }
        }
        return null;
    }

    public static String domainOf(String url) {
        return url == null ? null : cleanDomain(url);
    }

    // ------------------------------------------------------------------ HTML to text

    private static String titleOf(String html) {
        String lower = html.toLowerCase();
        Integer s = lower.indexOf('<title');
        if (s < 0) {
            return null;
        }
        s = lower.indexOf('>', s);
        Integer e = s < 0 ? -1 : lower.indexOf('</title>', s);
        if (s < 0 || e < 0) {
            return null;
        }
        String t = cleanText(html.substring(s + 1, e));
        return String.isBlank(t) ? null : t;
    }

    private static String htmlToText(String html) {
        String t = stripBlocks(html, 'script');
        t = stripBlocks(t, 'style');
        t = stripBlocks(t, 'noscript');
        t = t.replaceAll('<[^>]+>', ' ');
        return cleanText(t);
    }

    private static String cleanText(String s) {
        String t = s.replace('&nbsp;', ' ').replace('&amp;', '&').replace('&#39;', '\'').replace('&quot;', '');
        return t.normalizeSpace();
    }

    /** Removes whole blocks such as <script>...</script> so their code is not read as text. */
    private static String stripBlocks(String html, String tag) {
        String t = html;
        while (true) {
            String lower = t.toLowerCase();
            Integer s = lower.indexOf('<' + tag);
            if (s < 0) {
                break;
            }
            Integer closeTag = lower.indexOf('</' + tag, s);
            if (closeTag < 0) {
                break;
            }
            Integer closeBracket = lower.indexOf('>', closeTag);
            if (closeBracket < 0) {
                break;
            }
            t = t.left(s) + ' ' + t.substring(closeBracket + 1);
        }
        return t;
    }

    // ------------------------------------------------------------------ links

    private static Map<String, String> linksOf(String html, String pageUrl) {
        Map<String, String> links = new Map<String, String>();
        String dq = String.fromCharArray(new List<Integer>{ 34 });
        String sq = String.fromCharArray(new List<Integer>{ 39 });
        String lower = html.toLowerCase();
        Integer pos = lower.indexOf('<a ');
        while (pos >= 0 && links.size() < MAX_LINKS) {
            Integer anchorEnd = lower.indexOf('</a>', pos);
            if (anchorEnd < 0) {
                break;
            }
            Integer tagEnd = lower.indexOf('>', pos);
            if (tagEnd > pos && tagEnd < anchorEnd) {
                String tag = html.substring(pos, tagEnd);
                Integer h = tag.toLowerCase().indexOf('href=');
                String text = htmlToText(html.substring(tagEnd + 1, anchorEnd)).left(80);
                if (h >= 0 && String.isNotBlank(text)) {
                    String rest = tag.substring(h + 5);
                    String q = rest.left(1);
                    String href;
                    if (q == dq || q == sq) {
                        String afterQuote = rest.substring(1);
                        Integer closeQuote = afterQuote.indexOf(q);
                        href = closeQuote < 0 ? null : afterQuote.left(closeQuote);
                    } else {
                        href = rest.split(' ')[0];
                    }
                    String abs = absolute(href, pageUrl);
                    if (abs != null && !links.containsKey(text)) {
                        links.put(text, abs);
                    }
                }
            }
            pos = lower.indexOf('<a ', anchorEnd);
        }
        return links;
    }

    private static String absolute(String href, String pageUrl) {
        if (String.isBlank(href) || href.startsWith('#') || href.startsWithIgnoreCase('mailto:')
            || href.startsWithIgnoreCase('tel:') || href.startsWithIgnoreCase('javascript:')) {
            return null;
        }
        if (href.startsWithIgnoreCase('http://') || href.startsWithIgnoreCase('https://')) {
            return href;
        }
        Integer slash = pageUrl.indexOf('/', 8);
        String origin = slash < 0 ? pageUrl : pageUrl.left(slash);
        if (href.startsWith('//')) {
            return 'https:' + href;
        }
        if (href.startsWith('/')) {
            return origin + href;
        }
        return origin + '/' + href;
    }

    // ------------------------------------------------------------------ helpers

    private static String cleanDomain(String raw) {
        String d = raw.trim().toLowerCase();
        if (d.startsWith('https://')) {
            d = d.substring(8);
        } else if (d.startsWith('http://')) {
            d = d.substring(7);
        }
        if (d.startsWith('www.')) {
            d = d.substring(4);
        }
        return d.substringBefore('/');
    }

    private static String normalize(String url) {
        if (url == null) {
            return '';
        }
        String u = url.toLowerCase();
        if (u.startsWith('https://')) {
            u = u.substring(8);
        } else if (u.startsWith('http://')) {
            u = u.substring(7);
        }
        if (u.startsWith('www.')) {
            u = u.substring(4);
        }
        return u.removeEnd('/');
    }
}