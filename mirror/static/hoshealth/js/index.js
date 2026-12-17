//解决手机页面左右滑动问题
let startX,startY;
document.addEventListener("touchstart",function(e){
    startX = e.touches[0].pageX; 
    startY = e.touches[0].pageY; 
});   
document.addEventListener("touchmove",function(e){
    var moveX = e.touches[0].pageX;
    var moveY = e.touches[0].pageY;
    if(Math.abs(moveX-startX)>Math.abs(moveY-startY)){
        /** 顶部一级分类导航需横向滑动，不在此拦截 */
        var t = e.target;
        if (t && t.closest && (t.closest(".index_nav_scroll") || t.closest(".home-team-scroll") || t.closest(".home-team-viewport"))) {
            return;
        }
        e.preventDefault();
    }
}, {passive: false});
 