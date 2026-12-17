/**
 * 模块注册表：声明式能力位，壳按身份过滤后挂载。
 * 扩展教师端：新增 modules/*.js 并 register 一行即可。
 */
(function (window) {
    var catalog = [];

    function register(moduleDef) {
        if (!moduleDef || !moduleDef.id || typeof moduleDef.mount !== 'function') {
            throw new Error('Invalid smart module');
        }
        catalog.push(moduleDef);
    }

    function forRole(role) {
        return catalog
            .filter(function (m) {
                return !m.roles || m.roles.indexOf(role) >= 0;
            })
            .sort(function (a, b) {
                return (a.order || 0) - (b.order || 0);
            });
    }

    function tabsFor(role) {
        return forRole(role).filter(function (m) { return m.tab; });
    }

    function get(id) {
        for (var i = 0; i < catalog.length; i++) {
            if (catalog[i].id === id) {
                return catalog[i];
            }
        }
        return null;
    }

    window.SmartRegistry = {
        register: register,
        forRole: forRole,
        tabsFor: tabsFor,
        get: get
    };
})(window);
