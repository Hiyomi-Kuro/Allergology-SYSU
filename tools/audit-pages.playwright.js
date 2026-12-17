async (page) => {
    const routes = [
        '/hoshealth',
        '/hoshealth/category?categoryCode=TEACHER_STYLE',
        '/hoshealth/category?categoryCode=LESSON',
        '/hoshealth/category?categoryCode=SCIENCE',
        '/hoshealth/category?categoryCode=CASE',
        '/hoshealth/category?categoryCode=SCHEDULE',
        '/hoshealth/category?categoryCode=VIDEO_LIBRARY',
        '/hoshealth/search',
        '/hoshealth/content/254',
        '/hoshealth/content/244',
        '/hoshealth/teacher/254',
        '/hoshealth/bbs',
        '/hoshealth/bbs/post/3',
        '/hoshealth/bbs/post/create',
        '/hoshealth/bbs/my/posts',
        '/hoshealth/smart',
        '/hoshealth/smart#/courses',
        '/hoshealth/smart#/resources',
        '/hoshealth/smart/course/1',
        '/hoshealth/smart/course/13/files',
        '/hoshealth/smart/course/13/groups',
        '/hoshealth/smart/course/13/pending',
        '/hoshealth/smart/exam/1',
        '/hoshealth/smart/homework/1',
        '/hoshealth/my',
        '/hoshealth/my/profile',
        '/hoshealth/my/avatar',
        '/hoshealth/my/identity',
        '/hoshealth/my/favorites',
        '/hoshealth/my/comments',
        '/hoshealth/my/course-reviews',
        '/hoshealth/my/delegation',
        '/hoshealth/my/comment-delegation',
        '/hoshealth/care',
        '/hoshealth/about',
        '/hoshealth/workbench/onboard',
        '/login'
    ];
    const out = [];
    for (const route of routes) {
        const errors = [];
        const failed = [];
        const onConsole = (msg) => { if (msg.type() === 'error') errors.push(msg.text()); };
        const onPageError = (err) => errors.push('pageerror: ' + err.message);
        const onResponse = (res) => {
            if (res.status() >= 400) failed.push(res.status() + ' ' + res.url().replace('http://127.0.0.1:8090', ''));
        };
        page.on('console', onConsole);
        page.on('pageerror', onPageError);
        page.on('response', onResponse);
        try {
            await page.goto('http://127.0.0.1:8090' + route, { waitUntil: 'domcontentloaded', timeout: 20000 });
            await page.waitForTimeout(1200);
            const text = (await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 90)));
            out.push({ route, text, errors, failed });
        } catch (error) {
            out.push({ route, error: String(error.message || error), errors, failed });
        }
        page.off('console', onConsole);
        page.off('pageerror', onPageError);
        page.off('response', onResponse);
    }
    return out;
}
